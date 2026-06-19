'use client';

import { useEffect } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { useEditor } from './store';
import { usePalettes } from '@/palette/store';
import { DEMO_USER } from '@/api/devAuth';
import { Scene } from './render3d/Scene';
import { Palette } from '@/components/Palette';
import { Toolbar } from '@/components/Toolbar';
import { MeasurementHUD } from '@/components/MeasurementHUD';
import { DimensionsPanel } from '@/components/DimensionsPanel';
import { AttributesPanel } from '@/components/AttributesPanel';
import { PricingPanel } from '@/components/PricingPanel';
import { QuotePanel } from '@/components/QuotePanel';
import { ContextMenu } from '@/components/ContextMenu';

export default function EditorShell({ projectId }: { projectId: string }) {
  const error = useEditor((s) => s.error);
  const loaded = useEditor((s) => s.loaded);

  useEffect(() => {
    void useEditor.getState().load(projectId);
    usePalettes.getState().load(DEMO_USER); // load this user's palettes on entry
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
  }, [projectId]);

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
            <div style={{ position: 'absolute', top: 12, left: 12, padding: '8px 12px', background: 'var(--danger)', borderRadius: 8 }}>
              {error}
            </div>
          )}
          {!loaded && !error && (
            <div style={{ position: 'absolute', top: 12, left: 12 }} className="muted">
              Loading project…
            </div>
          )}
          <div style={{ position: 'absolute', bottom: 10, left: 12, fontSize: 11 }} className="muted">
            Left-drag: draw / move · Ctrl-click: multi-select · Double-click handle: delete / edge: insert · Click endpoint: extend · [ ] rotate ghost · Right-click: menu / finish · ⌘G: group
          </div>
          <ContextMenu />
        </div>

        <aside style={{ width: 280, borderLeft: '1px solid var(--line)', background: 'var(--panel)', overflowY: 'auto' }}>
          <MeasurementHUD />
          <DimensionsPanel />
          <AttributesPanel />
          <PricingPanel />
          <QuotePanel />
        </aside>
      </div>
    </div>
  );
}
