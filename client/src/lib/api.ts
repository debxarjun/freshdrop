const configuredApi = import.meta.env.VITE_API_URL?.replace(/\/$/, '');
export const API_BASE = configuredApi ? (configuredApi.endsWith('/api') ? configuredApi : `${configuredApi}/api`) : '/api';
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || (import.meta.env.DEV ? 'http://localhost:3001' : '');

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) { super(message); this.status = status; }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('freshdrop-token');
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: { ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
    });
  } catch { throw new ApiError('The Freshdrop API is offline. Start the server or use the demo view.'); }
  const payload = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(payload?.error || 'The request did not complete.', response.status);
  return payload as T;
}

export const saveToken = (token: string | null) => token ? localStorage.setItem('freshdrop-token', token) : localStorage.removeItem('freshdrop-token');
