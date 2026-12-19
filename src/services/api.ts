import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorBody, ApiSuccess, Paginated } from '@/types';

/**
 * Centralized API client.
 * - Access token lives in memory only (never localStorage) → not readable after XSS-persisted reloads.
 * - Refresh token is an httpOnly SameSite=Strict cookie handled by the browser.
 * - On 401 the client refreshes once (shared promise for concurrent requests) and retries.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
  timeout: 20_000,
});

let accessToken: string | null = null;
let onAuthLost: (() => void) | null = null;

export const tokenStore = {
  get: () => accessToken,
  set: (t: string | null) => {
    accessToken = t;
  },
  onAuthLost: (cb: () => void) => {
    onAuthLost = cb;
  },
};

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshing: Promise<string | null> | null = null;

/** Exchanges the refresh cookie for a new access token. Returns null if the session is gone. */
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= api
    .post<ApiSuccess<{ accessToken: string }>>('/auth/refresh', undefined, { _skipAuthRetry: true } as AxiosRequestConfig)
    .then((r) => {
      tokenStore.set(r.data.data.accessToken);
      return r.data.data.accessToken;
    })
    .catch(() => {
      tokenStore.set(null);
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

type RetryConfig = InternalAxiosRequestConfig & { _retried?: boolean; _skipAuthRetry?: boolean };

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config as RetryConfig | undefined;
    const status = error.response?.status;
    const isAuthEndpoint = config?.url?.startsWith('/auth/') && !config.url.startsWith('/auth/me');
    if (status === 401 && config && !config._retried && !config._skipAuthRetry && !isAuthEndpoint) {
      config._retried = true;
      const token = await refreshAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
        return api(config);
      }
      onAuthLost?.();
    }
    return Promise.reject(error);
  },
);

// ─── Typed helpers ─────────────────────────────────────────────────────────

/** `config` is for per-request options such as a longer `timeout` or an abort `signal`. */
export async function get<T>(url: string, params?: object, config?: Pick<AxiosRequestConfig, 'timeout' | 'signal'>): Promise<T> {
  const r = await api.get<ApiSuccess<T>>(url, { ...config, params: clean(params) });
  return r.data.data;
}

export async function getPage<T>(url: string, params?: object): Promise<Paginated<T>> {
  const r = await api.get<ApiSuccess<T[]>>(url, { params: clean(params) });
  return { items: r.data.data, meta: r.data.meta! };
}

export async function post<T>(url: string, body?: unknown, config?: Pick<AxiosRequestConfig, 'timeout' | 'signal'>): Promise<T> {
  const r = await api.post<ApiSuccess<T>>(url, body, config);
  return r.data.data;
}

export async function patch<T>(url: string, body?: unknown): Promise<T> {
  const r = await api.patch<ApiSuccess<T>>(url, body);
  return r.data.data;
}

export async function put<T>(url: string, body?: unknown): Promise<T> {
  const r = await api.put<ApiSuccess<T>>(url, body);
  return r.data.data;
}

/** Fetches a protected file and hands it to the browser as a download. */
export async function download(url: string, fileName: string, params?: object) {
  const r = await api.get<Blob>(url, { params: clean(params), responseType: 'blob', timeout: 120_000 });
  const href = URL.createObjectURL(r.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export async function upload<T>(url: string, file: File, params: object): Promise<T> {
  const r = await api.post<ApiSuccess<T>>(url, file, {
    params: { ...params, fileName: file.name, mimeType: file.type || undefined },
    headers: { 'Content-Type': 'application/octet-stream' },
    timeout: 120_000,
  });
  return r.data.data;
}

export async function del<T = null>(url: string): Promise<T> {
  const r = await api.delete<ApiSuccess<T>>(url);
  return r.data.data;
}

/** Drops empty values so they don't become `?search=` filters. */
function clean(params?: object) {
  if (!params) return undefined;
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null));
}

/** Human readable error message from any thrown value. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.') {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined;
    if (body?.error?.details?.length) return body.error.details.map((d) => d.message).join(' · ');
    if (body?.error?.message) return body.error.message;
    if (err.code === 'ECONNABORTED') return 'The server took too long to respond.';
    if (!err.response) return 'Cannot reach the server. Check your connection.';
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

/** Field-level errors from a 400 VALIDATION_ERROR, keyed by path. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!axios.isAxiosError(err)) return {};
  const details = (err.response?.data as ApiErrorBody | undefined)?.error?.details ?? [];
  return Object.fromEntries(details.map((d) => [d.path, d.message]));
}

export const errorCode = (err: unknown) => (axios.isAxiosError(err) ? (err.response?.data as ApiErrorBody | undefined)?.error?.code : undefined);

export const httpStatus = (err: unknown) => (axios.isAxiosError(err) ? err.response?.status : undefined);
