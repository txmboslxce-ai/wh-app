import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { contactMap } from '../lib/data';
import { fmtDay, fmtShort, isOverdue } from '../lib/dates';
import { tagsOf, type Tag } from '../lib/types';
import Tabs from '../components/Tabs';
import AddDialog from '../components/AddDialog';

type Row = { id: string; name: string; location: string | null; tags: Tag[]; people: number; leads: number; last: string | null; next: string | null };

export default function Companies() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('All');
  const [tag, setTag] = useState('');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    (async () => {
      const [c, p, l, contact] = await Promise.all([
        supabase.from('companies').select('id,name,location,company_tags(tag:tags(id,name))').order('name'),
        supabase.from('people').select('id,company_id,next_follow_up').not('company_id', 'is', null),
        supabase.from('leads').select('company_id').eq('status', 'open'),
        contactMap(),
      ]);
      if (c.error) { setError(c.error.message); setLoading(false); return; }
      setRows((c.data || []).map((co: any) => {
        const ppl = (p.data || []).filter((x) => x.company_id === co.id);
        const lasts = ppl.map((x) => contact[x.id]?.last_reached_out).filter(Boolean) as string[];
        const nexts = ppl.map((x) => x.next_follow_up).filter(Boolean) as string[];
        return {
          id: co.id, name: co.name, location: co.location, tags: tagsOf(co.company_tags), people: ppl.length,
          leads: (l.data || []).filter((x) => x.company_id === co.id).length,
          last: lasts.sort().pop() || null, next: nexts.sort()[0] || null,
        };
      }));
      setLoading(false);
    })();
  }, []);

  const isClient = (r: Row) => r.tags.some((t) => t.name === 'Client');
  const tagNames = useMemo(() => Array.from(new Set(rows.flatMap((r) => r.tags.map((t) => t.name)))).sort(), [rows]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => (tab === 'All' || (tab === 'Clients' ? isClient(r) : !isClient(r)))
      && (!tag || r.tags.some((t) => t.name === tag))
      && (!needle || [r.name, r.location, ...r.tags.map((t) => t.name)].join(' ').toLowerCase().includes(needle)))
      .sort((a, b) => (a.next || '9999').localeCompare(b.next || '9999') || a.name.localeCompare(b.name));
  }, [rows, tab, tag, q]);

  return (
    <div className="wrap">
      <header className="between"><h1>Companies</h1><button className="btn" onClick={() => setAdding(true)}>+ Add company</button></header>
      <div>
        <label htmlFor="cq" className="sr">Search companies</label>
        <input id="cq" className="input" placeholder="Search by company, place or tag" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <section aria-label="Companies" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Tabs value={tab} onChange={setTab} items={[
          { key: 'All', label: 'All', count: rows.length },
          { key: 'Clients', label: 'Clients', count: rows.filter(isClient).length },
          { key: 'Others', label: 'Others', count: rows.filter((r) => !isClient(r)).length },
        ]} right={
          <select aria-label="Filter by tag" className="select bare" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">All tags</option>{tagNames.map((t) => <option key={t}>{t}</option>)}
          </select>
        } />
        {error && <div className="error">{error}</div>}
        {loading ? <div className="small muted">Loading…</div> : shown.length === 0 ? (
          <div className="empty">{rows.length ? 'Nothing matches.' : 'No companies yet.'}</div>
        ) : (
          <div className="card table">
            <div className="thead">
              <span className="cell-main" style={{ whiteSpace: 'normal' }}>Company</span><span className="cell-tags">Tags</span>
              <span style={{ width: 52, textAlign: 'right' }}>People</span><span style={{ width: 44, textAlign: 'right' }}>Leads</span>
              <span style={{ width: 92 }}>Last contact</span><span style={{ width: 112 }}>Next follow-up</span>
            </div>
            {shown.map((r) => (
              <div key={r.id} className="trow">
                <div className="cell-main"><Link to={`/companies/${r.id}`} style={{ fontWeight: 600 }}>{r.name}</Link>
                  {r.location && <span className="small faint"> · {r.location}</span>}</div>
                <div className="cell-tags">{r.tags.map((t) => <span key={t.id} className="chip sm">{t.name}</span>)}</div>
                <span className="small" style={{ width: 52, textAlign: 'right' }}>{r.people}<span className="m-only">{r.people === 1 ? ' person' : ' people'}</span></span>
                <span className="small" style={{ width: 44, textAlign: 'right' }}>{r.leads}<span className="m-only">{r.leads === 1 ? ' lead' : ' leads'}</span></span>
                <span className="small" style={{ width: 92, color: r.last ? 'var(--ink-2)' : 'var(--ghost)' }}><span className="m-only">Last </span>{r.last ? fmtShort(r.last) : 'Never'}</span>
                <span className={'small' + (isOverdue(r.next) ? ' warn' : '')} style={{ width: 112, ...(r.next ? (isOverdue(r.next) ? {} : { fontWeight: 600, color: 'var(--navy)' }) : { color: 'var(--ghost)' }) }}>
                  <span className="m-only">Next </span>{r.next ? fmtDay(r.next) : 'None'}</span>
              </div>
            ))}
            <div className="tfoot">{shown.length} {shown.length === 1 ? 'company' : 'companies'}</div>
          </div>
        )}
      </section>
      {adding && <AddDialog initial="company" onClose={() => setAdding(false)} />}
    </div>
  );
}
