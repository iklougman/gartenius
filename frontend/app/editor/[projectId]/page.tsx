'use client';

import dynamic from 'next/dynamic';
import { use } from 'react';

// The editor is a client-only WebGL app — never SSR it (Pixi touches window).
const EditorShell = dynamic(() => import('@/editor/EditorShell'), {
  ssr: false,
  loading: () => (
    <div style={{ padding: 24, color: 'var(--muted)' }}>Loading editor…</div>
  ),
});

export default function EditorPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  return <EditorShell projectId={projectId} />;
}
