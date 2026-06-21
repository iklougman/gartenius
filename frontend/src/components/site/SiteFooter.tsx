import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer style={{ borderTop: '1px solid var(--line)', marginTop: 80 }}>
      <div
        style={{
          maxWidth: 1080, margin: '0 auto', padding: '32px 24px',
          display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center',
          fontSize: 14, color: 'var(--muted)',
        }}
      >
        <span style={{ fontWeight: 700, color: 'var(--text)' }}>🌿 Gartenius</span>
        <span>Garten planen in 3D – mit Live-Preis und Angebot.</span>
        <nav style={{ marginLeft: 'auto', display: 'flex', gap: 18 }} aria-label="Footer">
          <Link href="/login">Anmelden</Link>
          <Link href="/register">Registrieren</Link>
          <a href="/#faq">FAQ</a>
        </nav>
        <div style={{ flexBasis: '100%', color: 'var(--muted)', fontSize: 12 }}>
          © {new Date().getFullYear()} Gartenius · gartenius.de
        </div>
      </div>
    </footer>
  );
}
