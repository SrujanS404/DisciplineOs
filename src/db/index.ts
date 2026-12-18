import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT', '57P01', '08000', '08003', '08006']);
const TRANSIENT_MESSAGES = [
  'Connection terminated unexpectedly',
  'Connection terminated due to connection timeout',
  'Client has encountered a connection error',
  'terminating connection due to administrator command',
  'socket hang up',
  'read ECONNRESET',
];

export function isTransientDbError(error: unknown): boolean {
  let cur: unknown = error;
  for (let depth = 0; depth < 4 && cur; depth++) {
    if (typeof cur === 'object' && cur !== null) {
      const code = (cur as { code?: unknown }).code;
      if (typeof code === 'string' && TRANSIENT_CODES.has(code)) {
        return true;
      }
      const msg = (cur as { message?: unknown }).message;
      if (typeof msg === 'string' && TRANSIENT_MESSAGES.some((m) => msg.includes(m))) {
        return true;
      }
      cur = (cur as { cause?: unknown }).cause;
    } else {
      break;
    }
  }
  return false;
}

export async function withDbRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientDbError(err)) {
        await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const sqlHost = process.env.SQL_HOST || '';
    const isUnixSocket = sqlHost.startsWith('/');
    const useSsl = !isUnixSocket && process.env.SQL_SSL === 'true';
    global._postgresPool = new Pool({
      host: sqlHost || undefined,
      port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ssl: useSsl
        ? {
            rejectUnauthorized: process.env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false',
          }
        : undefined,
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: false,
    });

    global._postgresPool.on('error', (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      const isExpectedIdleClose =
        msg.includes('Connection terminated unexpectedly') ||
        msg.includes('ECONNRESET') ||
        msg.includes('EPIPE') ||
        msg.includes('terminating connection due to administrator command');
      if (!isExpectedIdleClose) {
        console.warn('SQL pool client notice:', msg);
      }
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await withDbRetry(() => pool.query('SELECT 1'), 1);
    return true;
  } catch (err) {
    console.error('Database health check failed:', err instanceof Error ? err.message : err);
    return false;
  }
}

export async function closeDatabasePool(): Promise<void> {
  if (global._postgresPool) {
    const p = global._postgresPool;
    global._postgresPool = undefined;
    await p.end();
  }
}

export const db = drizzle(pool, { schema });
