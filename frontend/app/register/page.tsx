'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/auth/AuthProvider';
import { AuthShell, fieldStyle, labelStyle, submitStyle, errorStyle } from '@/components/auth/AuthShell';
import { GoogleButton } from '@/components/auth/GoogleButton';

const nextTarget = () =>
  (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('next')) || '/app';

export default function RegisterPage() {
  const { register, loginWithGoogle } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) { setError('Das Passwort muss mindestens 6 Zeichen lang sein.'); return; }
    setBusy(true);
    try {
      await register(name, email, password);
      // New users land on the verify-email page (a verification mail was sent).
      router.replace('/verify-email');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const google = async () => {
    setError('');
    setBusy(true);
    try {
      await loginWithGoogle();
      router.replace(nextTarget());
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Konto erstellen"
      subtitle="Kostenlos registrieren und in Minuten deinen Garten planen."
      footer={<>Bereits registriert? <Link href="/login">Anmelden</Link></>}
    >
      <form onSubmit={submit}>
        <label style={labelStyle}>
          Name
          <input style={fieldStyle} type="text" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label style={labelStyle}>
          E-Mail
          <input style={fieldStyle} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label style={labelStyle}>
          Passwort
          <input style={fieldStyle} type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <div style={errorStyle}>{error}</div>}
        <button type="submit" style={submitStyle} disabled={busy}>{busy ? 'Konto wird erstellt…' : 'Konto erstellen'}</button>
      </form>
      <div style={{ textAlign: 'center', margin: '16px 0 0', fontSize: 12, color: 'var(--muted)' }}>oder</div>
      <GoogleButton label="Mit Google registrieren" disabled={busy} onClick={google} />
      <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 16, textAlign: 'center' }}>
        Mit der Registrierung stimmst du der Verarbeitung deiner Daten zur Bereitstellung des Dienstes zu.
      </p>
    </AuthShell>
  );
}
