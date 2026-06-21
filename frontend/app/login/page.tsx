'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/auth/AuthProvider';
import { AuthShell, fieldStyle, labelStyle, submitStyle, errorStyle } from '@/components/auth/AuthShell';
import { GoogleButton } from '@/components/auth/GoogleButton';

const nextTarget = () =>
  (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('next')) || '/app';

export default function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
      router.replace(nextTarget());
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Willkommen zurück"
      subtitle="Melde dich an, um deine Gärten zu planen."
      footer={<>Noch kein Konto? <Link href="/register">Registrieren</Link></>}
    >
      <form onSubmit={(e) => { e.preventDefault(); run(() => login(email, password)); }}>
        <label style={labelStyle}>
          E-Mail
          <input style={fieldStyle} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label style={labelStyle}>
          Passwort
          <input style={fieldStyle} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <div style={{ textAlign: 'right', marginTop: 8 }}>
          <Link href="/reset-password" style={{ fontSize: 13 }}>Passwort vergessen?</Link>
        </div>
        {error && <div style={errorStyle}>{error}</div>}
        <button type="submit" style={submitStyle} disabled={busy}>{busy ? 'Anmelden…' : 'Anmelden'}</button>
      </form>
      <div style={{ textAlign: 'center', margin: '16px 0 0', fontSize: 12, color: 'var(--muted)' }}>oder</div>
      <GoogleButton label="Mit Google anmelden" disabled={busy} onClick={() => run(loginWithGoogle)} />
    </AuthShell>
  );
}
