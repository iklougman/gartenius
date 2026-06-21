import Link from 'next/link';

// Marketing header: brand + primary nav + auth CTAs. Static (server component)
// so the landing stays fully server-rendered for SEO.
export function SiteHeader() {
  return (
    <header
      style={{
        position: 'sticky', top: 0, zIndex: 10,
        backdropFilter: 'saturate(140%) blur(8px)',
        background: 'rgba(255,255,255,0.78)',
        borderBottom: '1px solid var(--line)',
      }}
    >
      <div
        style={{
          maxWidth: 1080, margin: '0 auto', padding: '12px 24px',
          display: 'flex', alignItems: 'center', gap: 16,
        }}
      >
        <Link href="/" style={{ fontWeight: 700, fontSize: 18, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
          🌿 Gartenius
        </Link>
        <nav style={{ display: 'flex', gap: 18, marginLeft: 12, fontSize: 14 }} aria-label="Hauptnavigation">
          <a href="/#funktionen" style={{ color: 'var(--muted)' }}>Funktionen</a>
          <a href="/#ablauf" style={{ color: 'var(--muted)' }}>So funktioniert&apos;s</a>
          <a href="/#faq" style={{ color: 'var(--muted)' }}>FAQ</a>
        </nav>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10, alignItems: 'center' }}>
          <Link href="/login" style={{ fontSize: 14, fontWeight: 600 }}>Anmelden</Link>
          <Link
            href="/register"
            style={{
              fontSize: 14, fontWeight: 600, color: '#fff',
              background: 'var(--accent)', padding: '8px 14px', borderRadius: 9,
            }}
          >
            Kostenlos starten
          </Link>
        </div>
      </div>
    </header>
  );
}
