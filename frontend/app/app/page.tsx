'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/auth/AuthProvider';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { api } from '@/api/client';

// The seeded demo gardens (see internal/seed) — openable by any signed-in user.
const DEMOS = [
  { id: '60000000-0000-0000-0000-000000000001', name: 'Reihenhausgarten Müller', note: '96 m² · Terrasse, Rasen, Zaun, Weg, Beleuchtung' },
  { id: '60000000-0000-0000-0000-000000000002', name: 'Familiengarten Schmidt', note: '360 m² · Terrasse, Pool, Hecke, Beete' },
  { id: '60000000-0000-0000-0000-000000000003', name: 'Starter-Garten Klein', note: '48 m² · Rasen, Weg, Zaun' },
];

export default function AppHome() {
  const { ready } = useRequireAuth();
  const { user, logout } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!ready) {
    return <div className="theme-light brand-surface" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>Lädt…</div>;
  }

  const createGarden = async () => {
    setError(''); setBusy(true);
    try {
      const res = await api.createProject({ name: 'Mein Garten', regionCode: 'DE-BY' });
      router.push(`/editor/${res.projectId}`);
    } catch {
      setError('Garten konnte nicht erstellt werden. Läuft der Server?');
      setBusy(false);
    }
  };

  return (
    <div className="theme-light brand-surface" style={{ minHeight: '100vh' }}>
      <header style={{ borderBottom: '1px solid var(--line)', background: 'rgba(255,255,255,0.8)' }}>
        <div style={{ maxWidth: 960, margin: '0 auto', padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link href="/" style={{ fontWeight: 700, fontSize: 18, color: 'var(--text)' }}>🌿 Gartenius</Link>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 14, fontSize: 14 }}>
            {user?.email && <span className="muted">{user.email}</span>}
            <button onClick={async () => { await logout(); router.replace('/'); }} style={{ fontSize: 14 }}>Abmelden</button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 960, margin: '0 auto', padding: '40px 24px' }}>
        <h1 style={{ fontSize: 28, margin: '0 0 4px', letterSpacing: -0.3 }}>
          Willkommen{user?.displayName ? `, ${user.displayName}` : ''} 👋
        </h1>
        <p className="muted" style={{ marginTop: 0 }}>Starte einen neuen Garten oder öffne ein Beispiel.</p>

        <button className="primary" onClick={createGarden} disabled={busy}
          style={{ background: 'var(--accent)', color: '#fff', border: '1px solid var(--accent)', padding: '12px 18px', borderRadius: 11, fontWeight: 700, fontSize: 15, marginTop: 8 }}>
          {busy ? 'Wird erstellt…' : '＋ Neuen Garten erstellen'}
        </button>
        {error && <p style={{ color: '#b23b2c', fontSize: 14 }}>{error}</p>}

        <h2 style={{ fontSize: 18, marginTop: 36 }}>Beispielgärten</h2>
        <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
          {DEMOS.map((d) => (
            <Link key={d.id} href={`/editor/${d.id}`}
              style={{ display: 'block', padding: '16px 18px', background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 12, color: 'var(--text)' }}>
              <div style={{ fontWeight: 600 }}>{d.name}</div>
              <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{d.note}</div>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
