/** @type {import('next').NextConfig} */
const nextConfig = {
  // The editor mounts a single Pixi/WebGL context imperatively onto a canvas.
  // StrictMode's double-invoke would init two apps on one canvas (only one
  // WebGL context is allowed), so we disable it. Effect cleanup is still
  // correct — it's exercised on real unmount (route change).
  reactStrictMode: false,
  // The editor is a client-only WebGL app; nothing to SSR there. API base is
  // injected via NEXT_PUBLIC_API_BASE (empty → relative /v1, proxied below).
  env: {
    NEXT_PUBLIC_API_BASE: process.env.NEXT_PUBLIC_API_BASE ?? '',
  },
  // In Docker, the browser calls /v1 same-origin and the web container reverse-
  // proxies to the API over the bridge network — so the API needs no host port
  // and there's no CORS. Outside Docker (API_INTERNAL_URL unset), no rewrite is
  // added and the client uses an absolute NEXT_PUBLIC_API_BASE instead.
  async rewrites() {
    const api = process.env.API_INTERNAL_URL;
    return api ? [{ source: '/v1/:path*', destination: `${api}/v1/:path*` }] : [];
  },
};

export default nextConfig;
