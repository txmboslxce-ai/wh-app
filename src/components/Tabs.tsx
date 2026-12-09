import type { ReactNode } from 'react';

export type TabItem = { key: string; label: string; count?: number };

export default function Tabs({ items, value, onChange, right }: {
  items: TabItem[]; value: string; onChange: (k: string) => void; right?: ReactNode;
}) {
  return (
    <div className="tabs">
      <div className="list" role="tablist">
        {items.map((t) => (
          <button key={t.key} role="tab" aria-selected={value === t.key}
            className={'tab' + (value === t.key ? ' on' : '')} onClick={() => onChange(t.key)}>
            {t.label}{t.count !== undefined && <span className="n">{t.count}</span>}
          </button>
        ))}
      </div>
      {right && <div className="row" style={{ gap: 6 }}>{right}</div>}
    </div>
  );
}
