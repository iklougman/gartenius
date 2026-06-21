'use client';

import Link from 'next/link';

// Centered light card used by all auth pages (login/register/reset/verify).
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="theme-light brand-surface" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: '20px 24px' }}>
        <Link href="/" style={{ fontWeight: 700, fontSize: 18, color: 'var(--text)' }}>🌿 Gartenius</Link>
      </div>
      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <div style={{ width: '100%', maxWidth: 420 }}>
          <div style={{ background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 16, padding: 28, boxShadow: '0 12px 40px rgba(20,40,28,0.08)' }}>
            <h1 style={{ fontSize: 24, margin: '0 0 6px', letterSpacing: -0.3 }}>{title}</h1>
            {subtitle && <p style={{ color: 'var(--muted)', margin: '0 0 20px', fontSize: 14 }}>{subtitle}</p>}
            {children}
          </div>
          {footer && <div style={{ textAlign: 'center', marginTop: 18, fontSize: 14, color: 'var(--muted)' }}>{footer}</div>}
        </div>
      </main>
    </div>
  );
}

export const fieldStyle: React.CSSProperties = {
  width: '100%', padding: '11px 12px', borderRadius: 10, marginTop: 6,
  background: '#fff', color: 'var(--text)', border: '1px solid var(--line)', font: 'inherit',
};
export const labelStyle: React.CSSProperties = { fontSize: 13, fontWeight: 600, display: 'block', marginTop: 14 };
export const submitStyle: React.CSSProperties = {
  width: '100%', marginTop: 20, padding: '12px', borderRadius: 10, fontWeight: 700, fontSize: 15,
  background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)',
};
export const errorStyle: React.CSSProperties = {
  marginTop: 14, padding: '10px 12px', borderRadius: 9, fontSize: 13,
  background: 'rgba(224,106,90,0.12)', color: '#b23b2c', border: '1px solid rgba(224,106,90,0.3)',
};
export const okStyle: React.CSSProperties = {
  marginTop: 14, padding: '10px 12px', borderRadius: 9, fontSize: 13,
  background: 'rgba(46,158,91,0.12)', color: 'var(--accent-d)', border: '1px solid rgba(46,158,91,0.3)',
};
