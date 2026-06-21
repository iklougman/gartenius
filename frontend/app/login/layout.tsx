import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Anmelden',
  description: 'Melde dich bei Gartenius an, um deinen Garten in 3D zu planen.',
  alternates: { canonical: '/login' },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
