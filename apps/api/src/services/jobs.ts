import { randomUUID } from 'node:crypto';
import { PgBoss } from 'pg-boss';
import type { AppLogger } from '../logger.js';
import type { DomainStore } from '../repositories/domainTypes.js';
import type { FileStorage } from './files.js';
import { generateGstInvoicePdf } from './invoice.js';
import { sendAndPersistNotification, type PushSender } from './notifications.js';

export const JOB_NAMES = [
  'dispatch.booking',
  'dispatch.renotify',
  'dispatch.escalate_unassigned',
  'invoice.generate',
  'nightly.provider_tiers',
  'nightly.retention_cleanup',
] as const;

export type ParisevaJobName = (typeof JOB_NAMES)[number];

export interface JobEnqueueOptions {
  delaySeconds?: number;
}

export interface JobQueue {
  enqueue<T extends object>(
    name: ParisevaJobName,
    payload: T,
    options?: JobEnqueueOptions,
  ): Promise<string | null>;
  start(): Promise<void>;
  stop(): Promise<void>;
}

export interface JobQueueDeps {
  domainStore: DomainStore;
  pushSender: PushSender;
  fileStorage: FileStorage;
  logger: AppLogger;
}

export interface EnqueuedJobRecord {
  id: string;
  name: ParisevaJobName;
  payload: Record<string, unknown>;
  delaySeconds?: number;
  createdAt: Date;
}

/**
 * Executes a single background job against the domain store and notification/file services.
 */
export async function executeParisevaJob(
  name: ParisevaJobName,
  payload: Record<string, unknown>,
  deps: JobQueueDeps,
): Promise<void> {
  const { domainStore, pushSender, fileStorage, logger } = deps;

  switch (name) {
    case 'dispatch.booking': {
      const bookingId = typeof payload.bookingId === 'string' ? payload.bookingId : null;
      if (!bookingId) return;

      const excludeProviderIds = Array.isArray(payload.excludeProviderIds)
        ? payload.excludeProviderIds.filter((id): id is string => typeof id === 'string')
        : undefined;

      const { offeredProviderIds } = await domainStore.dispatchBooking(
        bookingId,
        excludeProviderIds ? { excludeProviderIds } : undefined,
      );
      const booking = await domainStore.getBookingDetail(bookingId);
      if (!booking) return;

      for (const providerId of offeredProviderIds) {
        await sendAndPersistNotification({
          store: domainStore,
          pushSender,
          userId: providerId,
          title: 'New Service Job Available',
          body: `Booking ${booking.bookingCode} for ${booking.slotDate} (${booking.slotStart}-${booking.slotEnd}) is available.`,
          data: {
            type: 'job_offer',
            bookingId: booking.id,
            bookingCode: booking.bookingCode,
          },
        });
      }
      return;
    }

    case 'dispatch.renotify': {
      const bookingId = typeof payload.bookingId === 'string' ? payload.bookingId : null;
      if (!bookingId) return;

      const booking = await domainStore.getBookingDetail(bookingId);
      if (
        !booking ||
        booking.providerId !== null ||
        !['requested', 'confirmed'].includes(booking.status)
      ) {
        return;
      }

      const { offeredProviderIds } = await domainStore.dispatchBooking(bookingId);
      for (const providerId of offeredProviderIds) {
        await sendAndPersistNotification({
          store: domainStore,
          pushSender,
          userId: providerId,
          title: 'Reminder: Service Job Still Open',
          body: `Booking ${booking.bookingCode} is awaiting a partner.`,
          data: {
            type: 'job_offer_reminder',
            bookingId: booking.id,
          },
        });
      }
      return;
    }

    case 'dispatch.escalate_unassigned': {
      const bookingId = typeof payload.bookingId === 'string' ? payload.bookingId : null;
      if (!bookingId) return;
      const booking = await domainStore.getBookingDetail(bookingId);
      if (
        booking &&
        booking.providerId === null &&
        ['requested', 'confirmed'].includes(booking.status)
      ) {
        logger.warn(
          { bookingId: booking.id, bookingCode: booking.bookingCode },
          'Booking escalated to operations unassigned queue',
        );
      }
      return;
    }

    case 'invoice.generate': {
      const bookingId = typeof payload.bookingId === 'string' ? payload.bookingId : null;
      if (!bookingId) return;

      const [invoice, pdfData, booking] = await Promise.all([
        domainStore.getBookingInvoice(bookingId),
        domainStore.getBookingInvoicePdfData(bookingId),
        domainStore.getBookingDetail(bookingId),
      ]);
      if (!invoice || !pdfData || !booking) return;

      const pdfBuffer = await generateGstInvoicePdf(pdfData);
      const fileId = randomUUID();
      const savedFile = await fileStorage.saveFile({
        fileId,
        visibility: 'private',
        mimeType: 'application/pdf',
        buffer: pdfBuffer,
      });

      await domainStore.createFileRecord({
        id: fileId,
        ownerUserId: booking.customerId,
        visibility: 'private',
        storageKey: savedFile.storageKey,
        mimeType: 'application/pdf',
        sizeBytes: savedFile.sizeBytes,
      });

      logger.info(
        { bookingId, invoiceNumber: invoice.invoiceNumber, bytes: pdfBuffer.length },
        'Generated GST invoice PDF',
      );
      return;
    }

    case 'nightly.provider_tiers': {
      const result = await domainStore.recalculateProviderTiers();
      logger.info(result, 'Nightly provider tiers recalculated');
      return;
    }

    case 'nightly.retention_cleanup': {
      const result = await domainStore.purgeOldLocationPings(30);
      logger.info(result, 'Nightly retention cleanup completed');
      return;
    }
  }
}

/**
 * In-memory JobQueue implementation for fast deterministic tests without PostgreSQL.
 */
export class InMemoryJobQueue implements JobQueue {
  public readonly jobs: EnqueuedJobRecord[] = [];
  private readonly deps?: JobQueueDeps;
  private readonly autoProcessImmediate: boolean;
  private running = false;

  constructor(options: { deps?: JobQueueDeps; autoProcessImmediate?: boolean } = {}) {
    this.deps = options.deps;
    this.autoProcessImmediate = options.autoProcessImmediate ?? true;
  }

  async enqueue<T extends object>(
    name: ParisevaJobName,
    payload: T,
    options?: JobEnqueueOptions,
  ): Promise<string | null> {
    const id = randomUUID();
    const record: EnqueuedJobRecord = {
      id,
      name,
      payload: { ...(payload as Record<string, unknown>) },
      delaySeconds: options?.delaySeconds,
      createdAt: new Date(),
    };
    this.jobs.push(record);

    if (
      this.autoProcessImmediate &&
      this.deps &&
      (!options?.delaySeconds || options.delaySeconds <= 0)
    ) {
      await executeParisevaJob(name, record.payload, this.deps);
    }

    return id;
  }

  async processPending(): Promise<void> {
    if (!this.deps) return;
    for (const job of this.jobs) {
      await executeParisevaJob(job.name, job.payload, this.deps);
    }
  }

  async start(): Promise<void> {
    this.running = true;
  }

  async stop(): Promise<void> {
    this.running = false;
  }

  isRunning(): boolean {
    return this.running;
  }
}

/**
 * PostgreSQL-backed background job queue powered by pg-boss.
 */
export class PgBossJobQueue implements JobQueue {
  private readonly connectionString: string;
  private readonly deps: JobQueueDeps;
  private boss: PgBoss | null = null;

  constructor(options: { connectionString: string; deps: JobQueueDeps }) {
    this.connectionString = options.connectionString;
    this.deps = options.deps;
  }

  async start(): Promise<void> {
    if (this.boss) {
      return;
    }

    const boss = new PgBoss({ connectionString: this.connectionString });
    boss.on('error', (err) => {
      this.deps.logger.error({ err }, 'pg-boss error');
    });

    await boss.start();

    for (const queueName of JOB_NAMES) {
      await boss.createQueue(queueName);
      await boss.work<Record<string, unknown>>(queueName, async (jobs) => {
        for (const job of jobs) {
          await executeParisevaJob(queueName, job.data ?? {}, this.deps);
        }
      });
    }

    await boss.schedule('nightly.provider_tiers', '0 2 * * *', {});
    await boss.schedule('nightly.retention_cleanup', '0 3 * * *', {});

    this.boss = boss;
    this.deps.logger.info('PgBossJobQueue started with all queues and nightly schedules');
  }

  async enqueue<T extends object>(
    name: ParisevaJobName,
    payload: T,
    options?: JobEnqueueOptions,
  ): Promise<string | null> {
    if (!this.boss) {
      throw new Error('PgBossJobQueue has not been started');
    }

    if (options?.delaySeconds && options.delaySeconds > 0) {
      return this.boss.sendAfter(name, payload, null, options.delaySeconds);
    }
    return this.boss.send(name, payload);
  }

  async stop(): Promise<void> {
    if (!this.boss) {
      return;
    }
    await this.boss.stop({ graceful: true });
    this.boss = null;
  }
}
