import type { MessageResponse } from './types';

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const API_BASE = '/api';

export function getToken() {
  return localStorage.getItem('otonota_token') || '';
}

export function setToken(token: string) {
  if (token) {
    localStorage.setItem('otonota_token', token);
  } else {
    localStorage.removeItem('otonota_token');
  }
}

export async function apiFetch<T = MessageResponse>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers);

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  headers.set('Accept', 'application/json');

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data: unknown = await res.json().catch(() => ({}));
  if (res.status === 401) {
    setToken('');
    window.dispatchEvent(new Event('otonota:unauthorized'));
  }
  if (!res.ok) {
    const message = data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
      ? data.message
      : '';
    throw new Error(message || `Request gagal (${res.status})`);
  }
  return data as T;
}

export function formatRp(num: number | string | null | undefined) {
  return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
}
