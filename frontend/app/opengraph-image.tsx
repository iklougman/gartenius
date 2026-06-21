import { ImageResponse } from 'next/og';

// Dynamic Open Graph / social-share image (no binary asset to maintain).
export const runtime = 'edge';
export const alt = 'Gartenius – Garten planen in 3D mit Live-Preis';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
          justifyContent: 'center', padding: '80px',
          background: 'linear-gradient(135deg, #0f1411 0%, #1f3a28 60%, #2e9e5b 100%)',
          color: '#ffffff', fontFamily: 'sans-serif',
        }}
      >
        <div style={{ fontSize: 40, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 12 }}>
          🌿 Gartenius
        </div>
        <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.1, marginTop: 24, maxWidth: 900 }}>
          Plane deinen Garten in 3D
        </div>
        <div style={{ fontSize: 32, marginTop: 20, color: '#d7f0df' }}>
          Exakte Maße · Live-Preis · Sofort-Angebot
        </div>
      </div>
    ),
    { ...size },
  );
}
