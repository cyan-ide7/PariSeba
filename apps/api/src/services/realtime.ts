import { LocationPingBodySchema, type AdminSubRole, type PrimaryRole } from '@pariseva/shared';
import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Namespace, type Socket } from 'socket.io';
import { z } from 'zod';
import type { AppLogger } from '../logger.js';
import type { AuthStore } from '../repositories/authStore.js';
import type { DomainStore } from '../repositories/domainTypes.js';
import { verifyAccessToken } from './crypto.js';

const JoinBookingPayloadSchema = z.union([
  z
    .string()
    .uuid()
    .transform((bookingId) => ({ bookingId })),
  z.object({ bookingId: z.string().uuid() }),
]);

export interface SocketAuthContext {
  userId: string;
  role: PrimaryRole;
  adminRoles: AdminSubRole[];
}

export interface ProviderLocationEvent {
  bookingId: string;
  providerId: string;
  lat: number;
  lng: number;
  recordedAt: string;
}

export interface BookingStatusEvent {
  bookingId: string;
  status: string;
  updatedAt: string;
}

export interface BookingExtraUpdatedEvent {
  bookingId: string;
  extraId: string;
  status: string;
}

export interface TrackingRealtimeEmitter {
  emitProviderLocation(bookingId: string, payload: ProviderLocationEvent): void;
  emitBookingStatus(bookingId: string, payload: BookingStatusEvent): void;
  emitBookingExtraUpdated(bookingId: string, payload: BookingExtraUpdatedEvent): void;
}

/**
 * Bindable publisher passed to Express routes so HTTP handlers can broadcast
 * Socket.IO events once the `/tracking` namespace is attached.
 */
export class TrackingRealtimePublisher implements TrackingRealtimeEmitter {
  private ns: Namespace | null = null;

  bindNamespace(namespace: Namespace): void {
    this.ns = namespace;
  }

  emitProviderLocation(bookingId: string, payload: ProviderLocationEvent): void {
    this.ns?.to(`booking:${bookingId}`).emit('provider:location', payload);
  }

  emitBookingStatus(bookingId: string, payload: BookingStatusEvent): void {
    this.ns?.to(`booking:${bookingId}`).emit('booking:status', payload);
  }

  emitBookingExtraUpdated(bookingId: string, payload: BookingExtraUpdatedEvent): void {
    this.ns?.to(`booking:${bookingId}`).emit('booking:extra_updated', payload);
  }
}

export interface AttachTrackingSocketOptions {
  jwtSecret: string;
  authStore: AuthStore;
  domainStore: DomainStore;
  logger: AppLogger;
  corsOrigin?: string;
  publisher?: TrackingRealtimePublisher;
}

function extractSocketToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.replace(/^Bearer\s+/i, '').trim();
  }
  const authHeader = socket.handshake.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return null;
}

/**
 * Attaches a Socket.IO server with JWT-authenticated `/tracking` namespace for live job tracking.
 */
export function attachTrackingSocketServer(
  httpServer: HttpServer,
  options: AttachTrackingSocketOptions,
) {
  const { jwtSecret, authStore, domainStore, logger } = options;
  const publisher = options.publisher ?? new TrackingRealtimePublisher();

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: options.corsOrigin ? options.corsOrigin.split(',').map((s) => s.trim()) : '*',
      credentials: true,
    },
  });

  const trackingNamespace = io.of('/tracking');
  publisher.bindNamespace(trackingNamespace);

  trackingNamespace.use(async (socket, next) => {
    try {
      const token = extractSocketToken(socket);
      if (!token) {
        next(new Error('UNAUTHORIZED: Missing access token'));
        return;
      }

      const payload = await verifyAccessToken(token, jwtSecret);
      const user = await authStore.findUserById(payload.sub);
      if (!user || user.status !== 'active') {
        next(new Error('UNAUTHORIZED: Account inactive or not found'));
        return;
      }

      const adminRoles = user.primaryRole === 'admin' ? await authStore.getAdminRoles(user.id) : [];

      const auth: SocketAuthContext = {
        userId: user.id,
        role: user.primaryRole,
        adminRoles,
      };
      socket.data.auth = auth;
      next();
    } catch {
      next(new Error('UNAUTHORIZED: Invalid or expired access token'));
    }
  });

  trackingNamespace.on('connection', (socket) => {
    const auth = socket.data.auth as SocketAuthContext | undefined;
    if (!auth) {
      socket.disconnect(true);
      return;
    }

    socket.on('join:booking', async (rawPayload: unknown, ack?: (resp: unknown) => void) => {
      try {
        const { bookingId } = JoinBookingPayloadSchema.parse(rawPayload);
        const booking = await domainStore.getBookingDetail(bookingId);
        if (!booking) {
          ack?.({ ok: false, code: 'BOOKING_NOT_FOUND', message: 'Booking not found' });
          return;
        }

        const isAllowedAdmin =
          auth.role === 'admin' &&
          (auth.adminRoles.includes('operations') || auth.adminRoles.includes('super_admin'));
        const isAuthorized =
          booking.customerId === auth.userId ||
          booking.providerId === auth.userId ||
          isAllowedAdmin;

        if (!isAuthorized) {
          ack?.({ ok: false, code: 'FORBIDDEN', message: 'Not authorized for booking room' });
          return;
        }

        await socket.join(`booking:${bookingId}`);
        ack?.({ ok: true, room: `booking:${bookingId}` });
      } catch (err) {
        logger.warn({ err, userId: auth.userId }, 'Failed join:booking on /tracking');
        ack?.({ ok: false, code: 'VALIDATION_ERROR', message: 'Invalid booking room request' });
      }
    });

    socket.on('location:ping', async (rawPayload: unknown, ack?: (resp: unknown) => void) => {
      try {
        if (auth.role !== 'provider') {
          ack?.({
            ok: false,
            code: 'FORBIDDEN',
            message: 'Only providers can send location pings',
          });
          return;
        }

        const body = LocationPingBodySchema.parse(rawPayload);
        const recordedAt = body.recordedAt ? new Date(body.recordedAt) : new Date();
        await domainStore.recordLocationPing({
          providerId: auth.userId,
          bookingId: body.bookingId,
          lat: body.lat,
          lng: body.lng,
          recordedAt,
        });

        publisher.emitProviderLocation(body.bookingId, {
          bookingId: body.bookingId,
          providerId: auth.userId,
          lat: body.lat,
          lng: body.lng,
          recordedAt: recordedAt.toISOString(),
        });

        ack?.({ ok: true });
      } catch (err) {
        logger.warn({ err, userId: auth.userId }, 'Failed location:ping on /tracking');
        ack?.({ ok: false, code: 'LOCATION_PING_FAILED', message: 'Unable to record location' });
      }
    });
  });

  return {
    io,
    trackingNamespace,
    emitProviderLocation: (bookingId: string, payload: ProviderLocationEvent) =>
      publisher.emitProviderLocation(bookingId, payload),
    emitBookingStatus: (bookingId: string, payload: BookingStatusEvent) =>
      publisher.emitBookingStatus(bookingId, payload),
    emitBookingExtraUpdated: (bookingId: string, payload: BookingExtraUpdatedEvent) =>
      publisher.emitBookingExtraUpdated(bookingId, payload),
  };
}
