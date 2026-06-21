import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/auth/AuthProvider';
import { I18nProvider } from '@/i18n';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://gartenius.de';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Gartenius – Garten planen in 3D mit Live-Preis',
    template: '%s · Gartenius',
  },
  description:
    'Gartenius ist der Gartenplaner zum Selbermachen: Plane deinen Garten in 3D mit exakten Maßen, Live-Preiskalkulation und sofortigem Angebot. Kostenlos starten.',
  applicationName: 'Gartenius',
  keywords: [
    'Gartenplaner', 'Garten planen 3D', 'Gartengestaltung online', 'Garten Kostenrechner',
    'Terrasse planen', 'Gartenplanung Software', 'Außenanlage planen',
  ],
  authors: [{ name: 'Gartenius' }],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'de_DE',
    siteName: 'Gartenius',
    url: SITE_URL,
    title: 'Gartenius – Garten planen in 3D mit Live-Preis',
    description:
      'Plane deinen Garten in 3D mit exakten Maßen, Live-Preiskalkulation und sofortigem Angebot.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Gartenius – Garten planen in 3D',
    description: 'Der Gartenplaner zum Selbermachen – in 3D, mit exakten Maßen und Live-Preis.',
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <I18nProvider>
          <AuthProvider>{children}</AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
