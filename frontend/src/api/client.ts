import type {
  AppendCommandsRequest,
  CatalogBundle,
  ProjectState,
  Quote,
} from './types';
import { DEMO_USER, DEV_SECRET, devToken } from './devAuth';
import { firebaseEnabled, getFirebaseAuth } from '@/lib/firebase';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:8080';

let cachedToken: { value: string; exp: number } | null = null;

/**
 * Returns a bearer token for the API. When Firebase is configured, this is the
 * signed-in user's Firebase ID token (the SDK caches + refreshes it). Otherwise
 * it falls back to the HS256 dev token so local dev runs without Firebase.
 */
export async function getToken(): Promise<string> {
  if (firebaseEnabled) {
    const user = getFirebaseAuth()?.currentUser;
    if (!user) throw new ApiError(401, 'not authenticated');
    return user.getIdToken();
  }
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
    throw new ApiError(res.status, cleanErrorMessage(text, res.status, res.statusText));
  }
  return (await res.json()) as T;
}

// Backend errors are short JSON/plain text; but a misrouted request (e.g. the
// API isn't running and the dev server answers) returns a full HTML page. Never
// surface raw HTML or an essay as an error message — keep it short and useful.
function cleanErrorMessage(body: string, status: number, statusText: string): string {
  const t = body.trim();
  const looksHtml = t.startsWith('<') || /<\/?html/i.test(t);
  if (!t || looksHtml || t.length > 300) {
    return statusText ? `${status} ${statusText}` : `Request failed (${status})`;
  }
  return t;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const api = {
  base: API_BASE,
  getToken,

  createProject: (body: { name: string; regionCode: string }) =>
    req<ProjectState>('POST', '/projects', body),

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
