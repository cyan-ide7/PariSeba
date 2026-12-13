import type { ApiErrorPayload } from '@pariseva/shared';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFoundHandler: RequestHandler = (req, res) => {
  const payload: ApiErrorPayload = {
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
  };
  res.status(404).json(payload);
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    const payload: ApiErrorPayload = {
      code: err.code,
      message: err.message,
      details: err.details,
    };
    res.status(err.status).json(payload);
    return;
  }

  if (err instanceof ZodError) {
    const payload: ApiErrorPayload = {
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: err.flatten(),
    };
    res.status(400).json(payload);
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.too.large'
  ) {
    const payload: ApiErrorPayload = {
      code: 'FILE_TOO_LARGE',
      message: 'Request payload exceeds maximum allowed size',
    };
    res.status(413).json(payload);
    return;
  }

  req.log?.error({ err }, 'Unhandled error');
  const payload: ApiErrorPayload = {
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
  };
  res.status(500).json(payload);
};
