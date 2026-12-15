import type { AppLanguage } from '../../types';
import { getTranslation } from './i18n';

export interface RetryOptions {
  timeoutMs?: number;
  retries?: number;
  baseDelayMs?: number;
  retryOnStatuses?: number[];
}

export class ResilientNetworkError extends Error {
  public readonly status?: number;
  public readonly isTimeout: boolean;
  public readonly isOffline: boolean;

  constructor(
    message: string,
    opts?: { status?: number; isTimeout?: boolean; isOffline?: boolean }
  ) {
    super(message);
    this.name = 'ResilientNetworkError';
    this.status = opts?.status;
    this.isTimeout = Boolean(opts?.isTimeout);
    this.isOffline = Boolean(opts?.isOffline);
  }
}

const DEFAULT_RETRY_STATUSES = [408, 429, 500, 502, 503, 504];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithTimeoutAndRetry(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: RetryOptions = {}
): Promise<Response> {
  const {
    timeoutMs = 12000,
    retries = 2,
    baseDelayMs = 350,
    retryOnStatuses = DEFAULT_RETRY_STATUSES,
  } = options;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ResilientNetworkError('Offline: unable to reach server', { isOffline: true });
  }

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(input, {
        ...init,
        signal: init.signal || controller.signal,
      });
      clearTimeout(timer);

      if (retryOnStatuses.includes(response.status) && attempt < retries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await sleep(delay);
        continue;
      }
      return response;
    } catch (err: unknown) {
      clearTimeout(timer);
      lastError = err;
      const isAbort =
        (err instanceof Error && err.name === 'AbortError') ||
        (typeof err === 'object' &&
          err !== null &&
          'name' in err &&
          (err as { name?: string }).name === 'AbortError');

      if (attempt < retries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await sleep(delay);
        continue;
      }

      if (isAbort) {
        throw new ResilientNetworkError('Request timed out', { isTimeout: true });
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Network request failed');
}

export function getFriendlyNetworkErrorMessage(
  err: unknown,
  lang: AppLanguage = 'en'
): string {
  const t = getTranslation(lang);
  if (err instanceof ResilientNetworkError) {
    if (err.isOffline) return t.networkOfflineError;
    if (err.isTimeout) return t.networkTimeoutError;
  }
  if (err instanceof Error) {
    const lower = err.message.toLowerCase();
    if (lower.includes('offline') || lower.includes('networkerror') || lower.includes('failed to fetch')) {
      return t.networkOfflineError;
    }
    if (lower.includes('timeout') || lower.includes('abort')) {
      return t.networkTimeoutError;
    }
    return err.message;
  }
  return t.networkTimeoutError;
}
