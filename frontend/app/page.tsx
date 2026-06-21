import Link from 'next/link';
import { SiteHeader } from '@/components/site/SiteHeader';
import { SiteFooter } from '@/components/site/SiteFooter';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://gartenius.de';

const FEATURES = [
  { icon: '🌳', title: '3D-Planung im Browser', text: 'Zeichne Rasen, Terrasse, Wege und Beete direkt in 3D – ganz ohne Installation.' },
  { icon: '📐', title: 'Exakte Maße', text: 'Jedes Element wird zentimetergenau berechnet – Flächen, Längen und Mengen stimmen.' },
  { icon: '💶', title: 'Live-Preis', text: 'Die Kostenschätzung aktualisiert sich in Echtzeit, während du planst.' },
  { icon: '📄', title: 'Sofort-Angebot', text: 'Erstelle aus deinem Entwurf ein nachvollziehbares Angebot mit einem Klick.' },
  { icon: '🧱', title: 'Echte Materialien', text: 'Wähle aus einer Palette realer Beläge, Pflanzen und Strukturen mit Materialvorschau.' },
  { icon: '🔒', title: 'Sicher gespeichert', text: 'Deine Projekte sind deinem Konto zugeordnet und werden automatisch gesichert.' },
];

const STEPS = [
  { n: '1', title: 'Konto erstellen', text: 'Kostenlos mit E-Mail oder Google registrieren.' },
  { n: '2', title: 'Garten zeichnen', text: 'Flächen aufziehen, Objekte platzieren, Maße ablesen.' },
  { n: '3', title: 'Preis & Angebot', text: 'Live-Kalkulation prüfen und Angebot exportieren.' },
];

const FAQ = [
  { q: 'Was ist Gartenius?', a: 'Gartenius ist ein Online-Gartenplaner, mit dem du deinen Garten in 3D gestaltest, exakte Maße erhältst und sofort eine Preisschätzung sowie ein Angebot bekommst.' },
  { q: 'Ist Gartenius kostenlos?', a: 'Du kannst kostenlos ein Konto erstellen und mit dem Planen beginnen. Für die Registrierung genügen E-Mail und Passwort oder dein Google-Konto.' },
  { q: 'Brauche ich eine Installation?', a: 'Nein. Gartenius läuft komplett im Browser – auf Desktop und Tablet, ohne Download.' },
  { q: 'Wie genau ist die Preisschätzung?', a: 'Die Kalkulation basiert auf den gezeichneten Flächen, Längen und Mengen sowie hinterlegten Material- und Arbeitspreisen und aktualisiert sich live.' },
  { q: 'Wie melde ich mich an?', a: 'Über die Anmeldeseite mit E-Mail und Passwort oder mit einem Klick über Google. Ein Passwort kannst du jederzeit zurücksetzen.' },
];

// Structured data for search + AI answer engines.
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${SITE_URL}/#org`, name: 'Gartenius', url: SITE_URL },
    { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: SITE_URL, name: 'Gartenius', inLanguage: 'de-DE', publisher: { '@id': `${SITE_URL}/#org` } },
    {
      '@type': 'SoftwareApplication', name: 'Gartenius', applicationCategory: 'DesignApplication',
      operatingSystem: 'Web', inLanguage: 'de-DE',
      description: 'Online-Gartenplaner: Garten in 3D planen mit exakten Maßen, Live-Preis und Angebot.',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    },
    {
      '@type': 'FAQPage',
      mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ],
};

export default function Home() {
  return (
    <div className="theme-light">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader />

      {/* Hero */}
      <section className="brand-surface">
        <div style={{ maxWidth: 1080, margin: '0 auto', padding: '72px 24px 56px', textAlign: 'center' }}>
          <span style={{ display: 'inline-block', fontSize: 13, fontWeight: 600, color: 'var(--accent-d)', background: 'rgba(94,194,122,0.16)', padding: '5px 12px', borderRadius: 999, marginBottom: 18 }}>
            Der Gartenplaner zum Selbermachen
          </span>
          <h1 style={{ fontSize: 'clamp(32px, 5vw, 52px)', lineHeight: 1.08, margin: '0 auto 16px', maxWidth: 760, letterSpacing: -0.5 }}>
            Plane deinen Garten in <span style={{ color: 'var(--accent)' }}>3D</span> – mit exakten Maßen und Live-Preis
          </h1>
          <p style={{ fontSize: 18, color: 'var(--muted)', maxWidth: 620, margin: '0 auto 28px' }}>
            Zeichne Terrasse, Rasen, Wege und Beete im Browser. Gartenius berechnet Flächen,
            Mengen und Kosten in Echtzeit – und erstellt dein Angebot.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/register" style={ctaPrimary}>Kostenlos starten</Link>
            <Link href="/login" style={ctaSecondary}>Anmelden</Link>
          </div>
          <div style={{ marginTop: 40, height: 320, borderRadius: 16, border: '1px solid var(--line)', background: 'linear-gradient(160deg, #eaf5ea, #d6ecd9)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 14 }}>
            🌿 Interaktive 3D-Vorschau im Planer
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="funktionen" style={section}>
        <h2 style={h2}>Alles, was du für die Gartenplanung brauchst</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18, marginTop: 32 }}>
          {FEATURES.map((f) => (
            <article key={f.title} style={card}>
              <div style={{ fontSize: 28 }}>{f.icon}</div>
              <h3 style={{ fontSize: 17, margin: '12px 0 6px' }}>{f.title}</h3>
              <p style={{ color: 'var(--muted)', fontSize: 14, margin: 0 }}>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="ablauf" style={section}>
        <h2 style={h2}>So funktioniert&apos;s</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 18, marginTop: 32 }}>
          {STEPS.map((s) => (
            <div key={s.n} style={card}>
              <div style={{ width: 34, height: 34, borderRadius: 999, background: 'var(--accent)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>{s.n}</div>
              <h3 style={{ fontSize: 17, margin: '12px 0 6px' }}>{s.title}</h3>
              <p style={{ color: 'var(--muted)', fontSize: 14, margin: 0 }}>{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" style={{ ...section, maxWidth: 760 }}>
        <h2 style={h2}>Häufige Fragen</h2>
        <div style={{ marginTop: 24 }}>
          {FAQ.map((f) => (
            <details key={f.q} style={{ borderBottom: '1px solid var(--line)', padding: '16px 4px' }}>
              <summary style={{ fontWeight: 600, cursor: 'pointer', fontSize: 16 }}>{f.q}</summary>
              <p style={{ color: 'var(--muted)', fontSize: 15, margin: '10px 0 0' }}>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section style={{ ...section, textAlign: 'center' }}>
        <div style={{ ...card, background: 'linear-gradient(160deg, #f1f9f1, #e3f2e6)', padding: '40px 24px' }}>
          <h2 style={{ ...h2, marginBottom: 8 }}>Bereit, deinen Garten zu planen?</h2>
          <p style={{ color: 'var(--muted)', marginBottom: 20 }}>Erstelle dein kostenloses Konto und leg in wenigen Minuten los.</p>
          <Link href="/register" style={ctaPrimary}>Jetzt kostenlos starten</Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}

const section: React.CSSProperties = { maxWidth: 1080, margin: '0 auto', padding: '56px 24px 0' };
const h2: React.CSSProperties = { fontSize: 'clamp(24px, 3vw, 32px)', textAlign: 'center', margin: 0, letterSpacing: -0.3 };
const card: React.CSSProperties = { background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 14, padding: 20 };
const ctaPrimary: React.CSSProperties = { background: 'var(--accent)', color: '#fff', fontWeight: 600, padding: '13px 22px', borderRadius: 11, fontSize: 16 };
const ctaSecondary: React.CSSProperties = { background: 'var(--panel)', color: 'var(--text)', fontWeight: 600, padding: '13px 22px', borderRadius: 11, fontSize: 16, border: '1px solid var(--line)' };
