'use client';

import { useEffect } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { useEditor } from './store';
import { usePalettes } from '@/palette/store';
import { DEMO_USER } from '@/api/devAuth';
import { useAuth } from '@/auth/AuthProvider';
import { useRequireAuth } from '@/auth/useRequireAuth';
import { Scene } from './render3d/Scene';
import { Palette } from '@/components/Palette';
import { Toolbar } from '@/components/Toolbar';
import { NavControls } from '@/components/NavControls';
import { SunSlider } from '@/components/SunSlider';
import { ShortcutsOverlay } from '@/components/ShortcutsOverlay';
import { NewGardenDialog } from '@/components/NewGardenDialog';
import { GardenEmptyState } from '@/components/GardenEmptyState';
import { SitePanel } from '@/components/SitePanel';
import { MeasurementHUD } from '@/components/MeasurementHUD';
import { DimensionsPanel } from '@/components/DimensionsPanel';
import { AttributesPanel } from '@/components/AttributesPanel';
import { LayersPanel } from '@/components/LayersPanel';
import { PricingPanel } from '@/components/PricingPanel';
import { QuotePanel } from '@/components/QuotePanel';
import { ContextMenu } from '@/components/ContextMenu';
import { useT } from '@/i18n';

export default function EditorShell({ projectId }: { projectId: string }) {
  const t = useT();
  const error = useEditor((s) => s.error);
  const loaded = useEditor((s) => s.loaded);
  const { ready } = useRequireAuth(); // redirects to /login when signed out
  const { user } = useAuth();
  const paletteUser = user?.uid ?? DEMO_USER;

  useEffect(() => {
    if (!ready) return; // don't load (and 401) before auth is resolved
    void useEditor.getState().load(projectId);
    usePalettes.getState().load(paletteUser); // load this user's palettes on entry
    // Best-effort flush when the tab is hidden/closed so nothing is lost.
    const flush = () => void useEditor.getState()._autosave?.flush();
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    };
  }, [projectId, ready, paletteUser]);

  if (!ready) {
    return (
      <div style={{ height: '100vh', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <Toolbar />
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <aside style={{ width: 210, borderRight: '1px solid var(--line)', background: 'var(--panel)', display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
          <Palette />
        </aside>

        <div style={{ position: 'relative', flex: 1, minWidth: 0, background: '#0f1411' }}>
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ position: [14, 13, 18], fov: 45, near: 0.1, far: 2000 }}
            gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1 }}
            style={{ width: '100%', height: '100%', display: 'block' }}
          >
            <Scene />
          </Canvas>

          {error && (
            <div
              style={{
                position: 'absolute',
                top: 12,
                left: 12,
                maxWidth: 360,
                maxHeight: 120,
                overflow: 'auto',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                padding: '8px 10px',
                background: 'var(--danger)',
                borderRadius: 8,
                fontSize: 13,
                lineHeight: 1.35,
                wordBreak: 'break-word',
                boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
              }}
            >
              <span style={{ flex: 1 }}>{error}</span>
              <button
                onClick={() => useEditor.setState({ error: null })}
                aria-label={t('editorShell.dismissError')}
                style={{ background: 'transparent', border: 'none', color: 'inherit', padding: 0, lineHeight: 1, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
          )}
          {!loaded && !error && (
            <div style={{ position: 'absolute', top: 12, left: 12 }} className="muted">
              {t('editorShell.loadingProject')}
            </div>
          )}
          <div style={{ position: 'absolute', bottom: 10, left: 12, fontSize: 11, maxWidth: '60%' }} className="muted">
            {t('editorShell.hint')}
          </div>
          <SunSlider />
          <NavControls />
          <GardenEmptyState />
          <ContextMenu />
          <ShortcutsOverlay />
          <NewGardenDialog />
        </div>

        <aside style={{ width: 280, borderLeft: '1px solid var(--line)', background: 'var(--panel)', overflowY: 'auto' }}>
          <SitePanel />
          <MeasurementHUD />
          <DimensionsPanel />
          <AttributesPanel />
          <LayersPanel />
          <PricingPanel />
          <QuotePanel />
        </aside>
      </div>
    </div>
  );
}
