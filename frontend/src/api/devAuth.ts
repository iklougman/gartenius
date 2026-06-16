// Dev-only JWT minting in the browser, so the demo can authenticate against the
// backend without a real OIDC provider. Signs an HS256 token with a shared dev
// secret using Web Crypto. NEVER ship this — production uses a real IdP and the
// browser never holds the signing secret.

const b64url = (bytes: Uint8Array): string => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const enc = (obj: unknown) => b64url(new TextEncoder().encode(JSON.stringify(obj)));

/** Mint an HS256 token for the given subject (user id). */
export async function devToken(
  subject: string,
  secret: string,
  role = 'customer',
): Promise<string> {
  const header = enc({ alg: 'HS256', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = enc({ sub: subject, role, exp: now + 3600 });
  const data = `${header}.${payload}`;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return `${data}.${b64url(new Uint8Array(sig))}`;
}

// The seeded owner of the demo projects (see internal/seed). For the demo we
// sign in as Müller; any seeded user works since open/append aren't ownership-
// gated yet.
export const DEMO_USER = '10000000-0000-0000-0000-000000000001';
export const DEV_SECRET =
  process.env.NEXT_PUBLIC_DEV_JWT_SECRET ?? 'dev-insecure-secret-change-me';
