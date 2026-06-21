'use client';

import { useEditor } from '@/editor/store';
import { useT } from '@/i18n';
import type {
  GardenObject,
  Maintenance,
  MaterialTier,
  ObjectAttributes,
  Quality,
} from '@/editor/scene';

const MATERIALS: MaterialTier[] = ['basic', 'standard', 'premium'];
const QUALITIES: Quality[] = ['cheap', 'medium', 'high'];
const MAINTENANCE: Maintenance[] = ['low', 'medium', 'high'];

// Material / quality / maintenance — apply per object (when one is selected) or
// as the project default for new objects. All three multiply build cost.
export function AttributesPanel() {
  const t = useT();
  const scene = useEditor((s) => s.scene);
  const setObjectAttributes = useEditor((s) => s.setObjectAttributes);
  const setDefaultAttributes = useEditor((s) => s.setDefaultAttributes);

  const one =
    scene.selection.length === 1 ? scene.objects[scene.selection[0]] : undefined;
  const target: ObjectAttributes = one ? one.attributes : scene.defaultAttributes;
  const scope = one ? t('attributes.scopeThis') : t('attributes.scopeDefault');

  const apply = (patch: Partial<ObjectAttributes>) => {
    const next = { ...target, ...patch };
    if (one) setObjectAttributes(one.id, next);
    else setDefaultAttributes(next);
  };

  return (
    <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
      <div className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {t('attributes.title')} <span style={{ textTransform: 'none' }}>· {scope}</span>
      </div>
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        <Select label={t('attributes.material')} value={target.material} options={MATERIALS} optKey="materials" t={t} onChange={(v) => apply({ material: v as MaterialTier })} />
        <Select label={t('attributes.quality')} value={target.quality} options={QUALITIES} optKey="qualities" t={t} onChange={(v) => apply({ quality: v as Quality })} />
        <Select label={t('attributes.maintenance')} value={target.maintenance} options={MAINTENANCE} optKey="maintenanceLevels" t={t} onChange={(v) => apply({ maintenance: v as Maintenance })} />
      </div>
      <p className="muted" style={{ fontSize: 11, margin: '8px 0 0' }}>
        {t('attributes.hint')}
      </p>
    </div>
  );
}

function Select({
  label,
  value,
  options,
  optKey,
  t,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  optKey: string;
  t: (k: string) => string;
  onChange: (v: string) => void;
}) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <span className="muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          background: 'var(--panel-2)',
          color: 'var(--text)',
          border: '1px solid var(--line)',
          borderRadius: 6,
          padding: '4px 6px',
        }}
      >
        {options.map((o) => (
          <option key={o} value={o}>{t(`attributes.${optKey}.${o}`)}</option>
        ))}
      </select>
    </label>
  );
}
