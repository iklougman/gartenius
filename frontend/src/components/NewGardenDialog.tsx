'use client';

import { useEffect, useRef, useState } from 'react';
import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';

// "Create your garden" — the friendly entry point. The user sets the plot's
// 2D footprint (width × depth), optionally starts with a grass lawn, and on
// Create we generate the boundary + lawn in 3D. The "upload a plan/photo to AI"
// block is MOCK UI only (no upload, no model) — boundary detection comes later.
const toMm = (metres: number) => Math.round(metres * 100) * 10; // m → cm → mm
const clampDim = (v: number) => Math.min(200, Math.max(1, v));

export function NewGardenDialog() {
  const t = useT();
  const open = useEditor((s) => s.newGardenOpen);
  const setOpen = useEditor((s) => s.setNewGardenOpen);
  const createGarden = useEditor((s) => s.createGarden);
  const hasPlot = useEditor((s) => s.scene.site.boundary.ring.length >= 3);

  const [width, setWidth] = useState(10);
  const [depth, setDepth] = useState(8);
  const [withGrass, setWithGrass] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const widthRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Autofocus width when the dialog opens.
  useEffect(() => {
    if (open) widthRef.current?.focus();
  }, [open]);

  // Image preview (client-side only); revoke the object URL when it changes/unmounts.
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Esc closes the dialog.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const valid = width >= 1 && depth >= 1;
  const area = (width * depth).toFixed(width % 1 || depth % 1 ? 1 : 0);

  const submit = () => {
    if (!valid) return;
    createGarden(toMm(width), toMm(depth), withGrass);
  };

  const pickFile = (f: File | null) => setFile(f);

  return (
    <div
      onClick={() => setOpen(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        display: 'grid',
        placeItems: 'center',
        background: 'rgba(0,0,0,0.5)',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={hasPlot ? t('newGarden.resizeTitle') : t('newGarden.createTitle')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          // Enter submits, unless focus is on the (multiline-free) file button.
          if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
            e.preventDefault();
            submit();
          }
        }}
        style={{
          width: 'min(520px, 94vw)',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: 22,
          background: 'var(--panel)',
          border: '1px solid var(--line)',
          borderRadius: 14,
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <strong style={{ fontSize: 17 }}>{hasPlot ? t('newGarden.resizeTitle') : t('newGarden.createTitle')}</strong>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
              {t('newGarden.subtitle')}
            </p>
          </div>
          <button onClick={() => setOpen(false)} aria-label={t('common.close')} style={{ marginLeft: 12 }}>✕</button>
        </div>

        {/* ── plot size ─────────────────────────────────────────────── */}
        <div style={{ display: 'flex', gap: 18, marginTop: 18, alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: 10, flex: 1 }}>
            <DimField label={t('newGarden.width')} value={width} onChange={setWidth} inputRef={widthRef} />
            <DimField label={t('newGarden.depth')} value={depth} onChange={setDepth} />
            <div className="muted" style={{ fontSize: 13 }}>
              = <span className="mono" style={{ color: 'var(--text)' }}>{area} m²</span>
            </div>
          </div>
          <PlotPreview width={width} depth={depth} />
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={withGrass} onChange={(e) => setWithGrass(e.target.checked)} />
          <span>{t('newGarden.withGrass')}</span>
        </label>

        {/* ── divider ───────────────────────────────────────────────── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0' }}>
          <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
          <span className="muted" style={{ fontSize: 12 }}>{t('newGarden.or')}</span>
          <div style={{ flex: 1, height: 1, background: 'var(--line)' }} />
        </div>

        {/* ── mock AI upload ────────────────────────────────────────── */}
        <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--muted)', marginBottom: 8 }}>
          {t('newGarden.uploadTitle')}
        </div>
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            pickFile(e.dataTransfer.files?.[0] ?? null);
          }}
          onClick={() => fileRef.current?.click()}
          style={{
            border: `1.5px dashed ${dragOver ? 'var(--accent)' : 'var(--line)'}`,
            background: dragOver ? 'rgba(94,194,122,0.08)' : 'var(--panel-2)',
            borderRadius: 10,
            padding: 14,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          {preview ? (
            <img src={preview} alt="" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--line)' }} />
          ) : (
            <div style={{ width: 52, height: 52, display: 'grid', placeItems: 'center', fontSize: 22 }}>⬆️</div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            {file ? (
              <div style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</div>
            ) : (
              <div style={{ fontSize: 13 }}>{t('newGarden.dropHint')}</div>
            )}
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>{t('newGarden.fileTypes')}</div>
          </div>
          {file && (
            <button
              onClick={(e) => { e.stopPropagation(); pickFile(null); if (fileRef.current) fileRef.current.value = ''; }}
              aria-label={t('newGarden.removeFile')}
              style={{ padding: '2px 8px' }}
            >
              ✕
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*,application/pdf"
            hidden
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <button disabled title={t('common.soon')} style={{ opacity: 0.5 }}>{t('newGarden.analyze')}</button>
          <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--accent)', border: '1px solid var(--accent)', borderRadius: 999, padding: '1px 7px' }}>
            {t('common.soon')}
          </span>
        </div>
        <p className="muted" style={{ fontSize: 11, margin: '6px 0 0' }}>
          {t('newGarden.aiHint')}
        </p>

        {/* ── footer ────────────────────────────────────────────────── */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          <button className="primary" onClick={submit} disabled={!valid}>
            {hasPlot ? t('newGarden.update') : t('newGarden.create')}
          </button>
        </div>
      </div>
    </div>
  );
}

function DimField({
  label,
  value,
  onChange,
  inputRef,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
      <span className="muted">{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <input
          ref={inputRef}
          type="number"
          min={1}
          max={200}
          step={0.5}
          value={value}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            onChange(Number.isFinite(v) ? clampDim(v) : 1);
          }}
          style={{
            width: 88,
            textAlign: 'right',
            background: 'var(--panel-2)',
            color: 'var(--text)',
            border: '1px solid var(--line)',
            borderRadius: 6,
            padding: '6px 8px',
            fontFamily: 'ui-monospace, monospace',
          }}
        />
        <span className="muted" style={{ fontSize: 12 }}>m</span>
      </span>
    </label>
  );
}

// Proportional top-down preview of the plot, so the shape is visible before
// committing. Constrained to a small box; aspect ratio mirrors width : depth.
function PlotPreview({ width, depth }: { width: number; depth: number }) {
  const box = 96;
  const scale = box / Math.max(width, depth, 1);
  const w = Math.max(6, width * scale);
  const h = Math.max(6, depth * scale);
  return (
    <div style={{ width: box, height: box, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
      <div
        style={{
          width: w,
          height: h,
          background: 'repeating-linear-gradient(45deg, rgba(94,194,122,0.18) 0 6px, rgba(94,194,122,0.07) 6px 12px)',
          border: '1.5px dashed var(--accent)',
          borderRadius: 3,
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <span className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>{width}×{depth}</span>
      </div>
    </div>
  );
}
