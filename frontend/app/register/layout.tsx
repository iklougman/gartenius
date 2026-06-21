import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Konto erstellen',
  description: 'Registriere dich kostenlos bei Gartenius und plane deinen Garten in 3D mit Live-Preis.',
  alternates: { canonical: '/register' },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
