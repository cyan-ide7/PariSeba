import type { Request, RequestHandler } from 'express';
import { HttpError } from '../middleware/errorHandler.js';

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (req: Request) => string;
}

/**
 * Lightweight in-memory sliding-window API rate limiter middleware.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const { windowMs, maxRequests } = options;
  const keyGenerator =
    options.keyGenerator ??
    ((req: Request) => req.auth?.userId ?? req.ip ?? req.socket.remoteAddress ?? 'anonymous');

  const hits = new Map<string, number[]>();

  return (req, res, next) => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const key = keyGenerator(req);

    const existing = hits.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      next(new HttpError(429, 'RATE_LIMITED', 'Too many requests, please try again later'));
      return;
    }

    recent.push(now);
    hits.set(key, recent);

    // Occasional lightweight prune to avoid unbounded key growth
    if (hits.size > 10_000) {
      for (const [entryKey, timestamps] of hits.entries()) {
        if (timestamps.length === 0 || (timestamps[timestamps.length - 1] ?? 0) <= cutoff) {
          hits.delete(entryKey);
        }
      }
    }

    next();
  };
}
