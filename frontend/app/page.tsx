import Link from 'next/link';

// The three seeded demo gardens (see internal/seed). In production this list
// comes from GET /v1/projects for the signed-in user.
const DEMOS = [
  { id: '60000000-0000-0000-0000-000000000001', name: 'Reihenhausgarten Müller', region: 'DE-BY', note: '96 m² · terrace, lawn, fence, path, lighting' },
  { id: '60000000-0000-0000-0000-000000000002', name: 'Familiengarten Schmidt', region: 'DE-BW', note: '360 m² · terrace, pool, hedge, beds, irrigation' },
  { id: '60000000-0000-0000-0000-000000000003', name: 'Starter-Garten Klein', region: 'DE-BY', note: '48 m² · lawn, path, fence' },
];

export default function Home() {
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: '64px 24px' }}>
      <h1 style={{ fontSize: 30, marginBottom: 4 }}>
        🌿 Gartenius<span className="muted" style={{ fontWeight: 400, fontSize: 20 }}>.de</span>
      </h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: 32 }}>
        The IKEA-kitchen-planner, for gardens — plan in 3D with exact measurements,
        live pricing and a quote. Open a demo project to start designing.
      </p>
      <div style={{ display: 'grid', gap: 12 }}>
        {DEMOS.map((d) => (
          <Link
            key={d.id}
            href={`/editor/${d.id}`}
            style={{
              display: 'block',
              padding: '16px 18px',
              background: 'var(--panel)',
              border: '1px solid var(--line)',
              borderRadius: 10,
              color: 'var(--text)',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 16 }}>{d.name}</div>
            <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
              {d.region} · {d.note}
            </div>
          </Link>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 32 }}>
        Requires the backend running with the seeded database (see project README).
      </p>
    </main>
  );
}
