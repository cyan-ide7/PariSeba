import { ApiClientError, JobStatusUpdateBody, JobStatusUpdateBodySchema } from '@pariseva/shared';
import { z } from 'zod';

const QueuedJobStatusActionSchema = z.object({
  id: z.string().uuid(),
  bookingId: z.string().uuid(),
  body: JobStatusUpdateBodySchema.extend({
    clientEventId: z.string().uuid(),
    occurredAt: z.string().datetime(),
  }),
  enqueuedAt: z.string().datetime(),
  attempts: z.number().int().nonnegative(),
  lastError: z.string().nullable().optional(),
});

export type QueuedJobStatusAction = z.infer<typeof QueuedJobStatusActionSchema>;

export interface OfflineQueueStorage {
  readQueueRaw(): Promise<string | null>;
  writeQueueRaw(raw: string): Promise<void>;
}

export interface FlushOfflineQueueResult {
  flushedCount: number;
  remainingCount: number;
  failedItem: QueuedJobStatusAction | null;
  error: unknown;
}

/**
 * Generates an RFC-4122 v4 UUID suitable for idempotent clientEventId tracking.
 */
export function generateClientEventId(): string {
  const cryptoObj = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const val = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return val.toString(16);
  });
}

/**
 * Returns true when an error indicates network unavailability or transient server outage
 * so job status updates should be persisted to the offline queue.
 */
export function isLikelyOfflineError(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    return error.status >= 500 || error.status === 429 || error.status === 0;
  }
  return true;
}

export async function loadOfflineQueue(
  storage: OfflineQueueStorage,
): Promise<QueuedJobStatusAction[]> {
  const raw = await storage.readQueueRaw();
  if (!raw) {
    return [];
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    if (!Array.isArray(parsedJson)) {
      return [];
    }
    const items: QueuedJobStatusAction[] = [];
    for (const entry of parsedJson) {
      const result = QueuedJobStatusActionSchema.safeParse(entry);
      if (result.success) {
        items.push(result.data);
      }
    }
    return items;
  } catch {
    return [];
  }
}

export async function saveOfflineQueue(
  storage: OfflineQueueStorage,
  items: QueuedJobStatusAction[],
): Promise<void> {
  await storage.writeQueueRaw(JSON.stringify(items));
}

export async function enqueueJobStatusAction(
  storage: OfflineQueueStorage,
  bookingId: string,
  body: JobStatusUpdateBody,
): Promise<{ queue: QueuedJobStatusAction[]; item: QueuedJobStatusAction }> {
  const current = await loadOfflineQueue(storage);
  const clientEventId = body.clientEventId ?? generateClientEventId();
  const existing = current.find((entry) => entry.id === clientEventId);
  if (existing) {
    return { queue: current, item: existing };
  }

  const nowIso = new Date().toISOString();
  const item: QueuedJobStatusAction = {
    id: clientEventId,
    bookingId,
    body: {
      ...body,
      clientEventId,
      occurredAt: body.occurredAt ?? nowIso,
    },
    enqueuedAt: nowIso,
    attempts: 0,
    lastError: null,
  };

  const nextQueue = [...current, item];
  await saveOfflineQueue(storage, nextQueue);
  return { queue: nextQueue, item };
}

export async function removeOfflineQueueItem(
  storage: OfflineQueueStorage,
  itemId: string,
): Promise<QueuedJobStatusAction[]> {
  const current = await loadOfflineQueue(storage);
  const nextQueue = current.filter((item) => item.id !== itemId);
  await saveOfflineQueue(storage, nextQueue);
  return nextQueue;
}

export async function clearOfflineQueue(storage: OfflineQueueStorage): Promise<void> {
  await saveOfflineQueue(storage, []);
}

/**
 * Flushes queued job status updates in strict FIFO order.
 * Stops at the first failure so subsequent transitions are not applied out of order.
 */
export async function flushOfflineQueue(
  storage: OfflineQueueStorage,
  sender: (bookingId: string, body: JobStatusUpdateBody) => Promise<unknown>,
): Promise<FlushOfflineQueueResult> {
  const queue = await loadOfflineQueue(storage);
  if (queue.length === 0) {
    return { flushedCount: 0, remainingCount: 0, failedItem: null, error: null };
  }

  let flushedCount = 0;

  for (let index = 0; index < queue.length; index += 1) {
    const item = queue[index];
    try {
      await sender(item.bookingId, item.body);
      flushedCount += 1;
      const remainingAfterSuccess = queue.slice(index + 1);
      await saveOfflineQueue(storage, remainingAfterSuccess);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to sync offline action';
      const updatedFailedItem: QueuedJobStatusAction = {
        ...item,
        attempts: item.attempts + 1,
        lastError: errorMessage,
      };
      const remaining = [updatedFailedItem, ...queue.slice(index + 1)];
      await saveOfflineQueue(storage, remaining);
      return {
        flushedCount,
        remainingCount: remaining.length,
        failedItem: updatedFailedItem,
        error: err,
      };
    }
  }

  return { flushedCount, remainingCount: 0, failedItem: null, error: null };
}
