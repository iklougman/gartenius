'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/auth/AuthProvider';
import { AuthShell, fieldStyle, labelStyle, submitStyle, errorStyle, okStyle } from '@/components/auth/AuthShell';

export default function ResetPasswordPage() {
  const { sendReset } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await sendReset(email);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Passwort zurücksetzen"
      subtitle="Wir senden dir einen Link zum Zurücksetzen deines Passworts."
      footer={<><Link href="/login">Zurück zur Anmeldung</Link></>}
    >
      {sent ? (
        <div style={okStyle}>
          Falls ein Konto mit <strong>{email}</strong> existiert, haben wir dir einen Link zum
          Zurücksetzen geschickt. Prüfe auch deinen Spam-Ordner.
        </div>
      ) : (
        <form onSubmit={submit}>
          <label style={labelStyle}>
            E-Mail
            <input style={fieldStyle} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <div style={errorStyle}>{error}</div>}
          <button type="submit" style={submitStyle} disabled={busy}>{busy ? 'Wird gesendet…' : 'Link senden'}</button>
        </form>
      )}
    </AuthShell>
  );
}
