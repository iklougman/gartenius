import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Gartenius — Garten planen',
  description: 'Plane deinen Garten in 3D, mit exakten Maßen, Live-Preis und Angebot. gartenius.de',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
