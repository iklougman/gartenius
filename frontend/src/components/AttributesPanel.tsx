'use client';

import { useEditor } from '@/editor/store';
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
  const scene = useEditor((s) => s.scene);
  const setObjectAttributes = useEditor((s) => s.setObjectAttributes);
  const setDefaultAttributes = useEditor((s) => s.setDefaultAttributes);

  const one =
    scene.selection.length === 1 ? scene.objects[scene.selection[0]] : undefined;
  const target: ObjectAttributes = one ? one.attributes : scene.defaultAttributes;
  const scope = one ? 'this element' : 'new elements (default)';

  const apply = (patch: Partial<ObjectAttributes>) => {
    const next = { ...target, ...patch };
    if (one) setObjectAttributes(one.id, next);
    else setDefaultAttributes(next);
  };

  return (
    <div style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
      <div className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 }}>
        Attributes <span style={{ textTransform: 'none' }}>· {scope}</span>
      </div>
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        <Select label="Material" value={target.material} options={MATERIALS} onChange={(v) => apply({ material: v as MaterialTier })} />
        <Select label="Quality" value={target.quality} options={QUALITIES} onChange={(v) => apply({ quality: v as Quality })} />
        <Select label="Maintenance" value={target.maintenance} options={MAINTENANCE} onChange={(v) => apply({ maintenance: v as Maintenance })} />
      </div>
      <p className="muted" style={{ fontSize: 11, margin: '8px 0 0' }}>
        Each level multiplies the build cost.
      </p>
    </div>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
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
          textTransform: 'capitalize',
        }}
      >
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
