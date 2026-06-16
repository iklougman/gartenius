import type {
  AppendCommandsRequest,
  CatalogBundle,
  ProjectState,
  Quote,
} from './types';
import { DEMO_USER, DEV_SECRET, devToken } from './devAuth';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:8080';

let cachedToken: { value: string; exp: number } | null = null;

/** Returns a valid bearer token, minting/refreshing as needed (dev flow). */
export async function getToken(): Promise<string> {
  const now = Date.now() / 1000;
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.value;
  const value = await devToken(DEMO_USER, DEV_SECRET);
  cachedToken = { value, exp: now + 3600 };
  return value;
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = await getToken();
  const res = await fetch(`${API_BASE}/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(res.status, text || res.statusText);
  }
  return (await res.json()) as T;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const api = {
  base: API_BASE,
  getToken,

  openProject: (id: string) => req<ProjectState>('GET', `/projects/${id}`),

  appendCommands: (id: string, batch: AppendCommandsRequest) =>
    req<ProjectState>('POST', `/projects/${id}/commands`, batch),

  syncCommands: (id: string, sinceSeq: number) =>
    req<unknown[]>('GET', `/projects/${id}/sync?sinceSeq=${sinceSeq}`),

  catalogBundle: (region: string) =>
    req<CatalogBundle>('GET', `/catalog/bundle?region=${encodeURIComponent(region)}`),

  createQuote: (id: string, body: { season?: string; contractorId?: string }) =>
    req<Quote>('POST', `/projects/${id}/quotes`, body),
};
