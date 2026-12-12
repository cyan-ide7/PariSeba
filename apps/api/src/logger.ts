import pino from 'pino';

export function createLogger(level: string = 'info') {
  return pino({
    level,
    base: { service: 'pariseva-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export type AppLogger = ReturnType<typeof createLogger>;
