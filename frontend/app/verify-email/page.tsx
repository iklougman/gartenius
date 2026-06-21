'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/auth/AuthProvider';
import { AuthShell, submitStyle, okStyle, errorStyle } from '@/components/auth/AuthShell';

export default function VerifyEmailPage() {
  const { user, resendVerification, logout } = useAuth();
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const resend = async () => {
    setError(''); setMsg('');
    try {
      await resendVerification();
      setMsg('Bestätigungs-E-Mail erneut gesendet.');
    } catch {
      setError('Konnte die E-Mail nicht senden. Bitte später erneut versuchen.');
    }
  };

  return (
    <AuthShell
      title="Bestätige deine E-Mail"
      subtitle={user?.email ? `Wir haben einen Bestätigungslink an ${user.email} gesendet.` : 'Wir haben dir einen Bestätigungslink gesendet.'}
      footer={<button onClick={async () => { await logout(); router.replace('/login'); }} style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontWeight: 600 }}>Abmelden</button>}
    >
      <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 0 }}>
        Öffne den Link in der E-Mail, um dein Konto zu aktivieren. Danach kannst du sofort loslegen.
      </p>
      {msg && <div style={okStyle}>{msg}</div>}
      {error && <div style={errorStyle}>{error}</div>}
      <button type="button" style={submitStyle} onClick={resend}>Bestätigungs-E-Mail erneut senden</button>
      <Link href="/app" style={{ display: 'block', textAlign: 'center', marginTop: 14, fontSize: 14 }}>Weiter zum Planer</Link>
    </AuthShell>
  );
}
