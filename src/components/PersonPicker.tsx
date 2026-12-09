import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export type PickedPerson = { id: string; full_name: string; title: string | null; company: { name: string } | null };

/** Search existing people by name and pick one. */
export default function PersonPicker({ onPick, placeholder = 'Search people', exclude = [] }: {
  onPick: (p: PickedPerson) => void; placeholder?: string; exclude?: string[];
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<PickedPerson[]>([]);
  useEffect(() => {
    const term = q.trim().replace(/[%,()]/g, '');
    if (term.length < 2) { setHits([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from('people').select('id,full_name,title,company:companies(name)').ilike('full_name', `%${term}%`).limit(8);
      setHits(((data || []) as any[]).filter((p) => !exclude.includes(p.id)));
    }, 200);
    return () => clearTimeout(t);
  }, [q, exclude.join(',')]);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <input className="input" style={{ minHeight: 38, padding: '6px 12px' }} placeholder={placeholder} aria-label={placeholder}
        value={q} onChange={(e) => setQ(e.target.value)} />
      {hits.map((p) => (
        <button key={p.id} className="hit small" style={{ background: 'none', border: 0, textAlign: 'left' }}
          onClick={() => { onPick(p); setQ(''); setHits([]); }}>
          <span style={{ fontWeight: 600 }}>{p.full_name}</span>
          <span className="tiny muted">{[p.title, p.company?.name].filter(Boolean).join(' · ')}</span>
        </button>
      ))}
      {q.trim().length >= 2 && hits.length === 0 && <span className="tiny muted">No match. Add them with + Add first.</span>}
    </div>
  );
}
