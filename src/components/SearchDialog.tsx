import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fmtShort } from '../lib/dates';

type Hit = { key: string; group: string; label: string; sub?: string; to: string };

export default function SearchDialog({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[]>([]);
  const [sel, setSel] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const term = q.trim().replace(/[%,()]/g, '');
    if (term.length < 2) { setHits([]); return; }
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const [people, companies, tagged, notes] = await Promise.all([
        supabase.from('people').select('id,full_name,title,company:companies(name)').or(`full_name.ilike.${like},title.ilike.${like},email.ilike.${like}`).limit(8),
        supabase.from('companies').select('id,name,location').ilike('name', like).limit(5),
        supabase.from('tags').select('name,person_tags(person:people(id,full_name)),company_tags(company:companies(id,name))').ilike('name', like).limit(3),
        supabase.from('notes').select('id,body,occurred_on,person:people!notes_person_id_fkey(id,full_name),company_id').ilike('body', like).order('occurred_on', { ascending: false }).limit(6),
      ]);
      const out: Hit[] = [];
      (people.data || []).forEach((p: any) => out.push({ key: 'p' + p.id, group: 'People', label: p.full_name, sub: [p.title, p.company?.name].filter(Boolean).join(' · '), to: `/people/${p.id}` }));
      (companies.data || []).forEach((c) => out.push({ key: 'c' + c.id, group: 'Companies', label: c.name, sub: c.location || '', to: `/companies/${c.id}` }));
      (tagged.data || []).forEach((t: any) => {
        (t.person_tags || []).slice(0, 5).forEach((r: any) => r.person && out.push({ key: 'tp' + r.person.id, group: `Tagged ${t.name}`, label: r.person.full_name, to: `/people/${r.person.id}` }));
        (t.company_tags || []).slice(0, 5).forEach((r: any) => r.company && out.push({ key: 'tc' + r.company.id, group: `Tagged ${t.name}`, label: r.company.name, to: `/companies/${r.company.id}` }));
      });
      (notes.data || []).forEach((n: any) => out.push({
        key: 'n' + n.id, group: 'Notes', label: n.body.slice(0, 90), sub: [n.person?.full_name, fmtShort(n.occurred_on)].filter(Boolean).join(' · '),
        to: n.person ? `/people/${n.person.id}` : `/companies/${n.company_id}`,
      }));
      const seen = new Set<string>();
      setHits(out.filter((h) => (seen.has(h.key) ? false : (seen.add(h.key), true))));
      setSel(0);
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  function go(h?: Hit) { if (!h) return; onClose(); navigate(h.to); }

  let lastGroup = '';
  return (
    <div className="dialog-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Search">
        <input autoFocus className="input" placeholder="Search people, companies, tags and notes" value={q}
          aria-label="Search"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel(Math.min(sel + 1, hits.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(sel - 1, 0)); }
            if (e.key === 'Enter') go(hits[sel]);
          }} />
        {q.trim().length >= 2 && hits.length === 0 && <div className="small muted">Nothing found.</div>}
        <div>
          {hits.map((h, i) => {
            const head = h.group !== lastGroup ? (lastGroup = h.group) : null;
            return (
              <div key={h.key}>
                {head && <div className="tiny faint" style={{ padding: '8px 10px 2px' }}>{head}</div>}
                <a href={h.to} className={'hit' + (i === sel ? ' on' : '')} onClick={(e) => { e.preventDefault(); go(h); }}>
                  <span style={{ fontWeight: 600 }}>{h.label}</span>{h.sub && <span className="tiny muted">{h.sub}</span>}
                </a>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
