import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Tabs from '../components/Tabs';
import AddDialog from '../components/AddDialog';
import { loadPeople } from '../lib/people';
import { fmtDay, fmtShort, isOverdue } from '../lib/dates';
import { WORK_TAGS, type Contact, type Person } from '../lib/types';

const TABS: [string, string | null][] = [['All', null], ['Clients', 'Client'], ['Warm', 'Warm'], ['Candidates', 'Candidate'], ['Cold', 'cold']];

function inTab(p: Person, tag: string | null) {
  if (!tag) return true;
  const names = p.tags.map((t) => t.name);
  if (tag === 'cold') return !names.some((n) => WORK_TAGS.includes(n));
  return names.includes(tag);
}

export default function People() {
  const [people, setPeople] = useState<Person[]>([]);
  const [contact, setContact] = useState<Record<string, Contact>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('All');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<'next' | 'last' | 'name'>('next');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    loadPeople().then((r) => { setPeople(r.people); setContact(r.contact); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const allTagNames = useMemo(() => Array.from(new Set(people.flatMap((p) => p.tags.map((t) => t.name)))).sort(), [people]);

  const rows = useMemo(() => {
    const tabTag = TABS.find((t) => t[0] === tab)?.[1] ?? null;
    const needle = q.trim().toLowerCase();
    const list = people.filter((p) => inTab(p, tabTag)
      && (!tag || p.tags.some((t) => t.name === tag))
      && (!needle || [p.full_name, p.title, p.company?.name, p.email, ...p.tags.map((t) => t.name)].join(' ').toLowerCase().includes(needle)));
    const last = (p: Person) => contact[p.id]?.last_reached_out || '';
    return list.sort((a, b) => {
      if (sort === 'name') return a.full_name.localeCompare(b.full_name);
      if (sort === 'last') return last(b).localeCompare(last(a));
      const an = a.next_follow_up || '9999', bn = b.next_follow_up || '9999';
      return an.localeCompare(bn) || a.full_name.localeCompare(b.full_name);
    });
  }, [people, contact, tab, tag, q, sort]);

  const counts = TABS.map(([label, t]) => ({ key: label, label, count: people.filter((p) => inTab(p, t)).length }));

  return (
    <div className="wrap">
      <header className="between">
        <h1>People</h1>
        <button className="btn" onClick={() => setAdding(true)}>+ Add person</button>
      </header>
      <div>
        <label htmlFor="pq" className="sr">Search people</label>
        <input id="pq" className="input" placeholder="Search by name, company, title, email or tag" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <section aria-label="People" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Tabs items={counts} value={tab} onChange={setTab} right={<>
          <select aria-label="Filter by tag" className="select bare" value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="">All tags</option>{allTagNames.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select aria-label="Sort" className="select bare" value={sort} onChange={(e) => setSort(e.target.value as any)}>
            <option value="next">Sort: next follow-up</option><option value="last">Sort: last contact</option><option value="name">Sort: name</option>
          </select>
        </>} />
        {error && <div className="error">{error}</div>}
        {loading ? <div className="small muted">Loading…</div> : rows.length === 0 ? (
          <div className="empty">{people.length ? 'Nothing matches. Try a different search or tag.' : 'No one here yet. Add your first person.'}</div>
        ) : (
          <div className="card table">
            <div className="thead">
              <span className="cell-main" style={{ whiteSpace: 'normal' }}>Person</span>
              <span className="cell-tags">Tags</span>
              <span style={{ width: 92 }}>Last contact</span>
              <span style={{ width: 112 }}>Next follow-up</span>
            </div>
            {rows.map((p) => {
              const last = contact[p.id]?.last_reached_out;
              const late = isOverdue(p.next_follow_up);
              return (
                <div key={p.id} className="trow">
                  <div className="cell-main">
                    <Link to={`/people/${p.id}`} style={{ fontWeight: 600 }}>{p.full_name}</Link>
                    {p.company && <span className="small"> · {p.company.name}</span>}
                    {p.title && <span className="small faint"> · {p.title}</span>}
                  </div>
                  <div className="cell-tags">{p.tags.map((t) => <span key={t.id} className="chip sm">{t.name}</span>)}</div>
                  <span className="small" style={{ width: 92, color: last ? 'var(--ink-2)' : 'var(--ghost)' }}><span className="m-only">Last </span>{last ? fmtShort(last) : 'Never'}</span>
                  <span className={'small' + (late ? ' warn' : '')} style={{ width: 112, whiteSpace: 'nowrap', ...(p.next_follow_up ? (late ? {} : { fontWeight: 600, color: 'var(--navy)' }) : { color: 'var(--ghost)' }) }}>
                    <span className="m-only">Next </span>{p.next_follow_up ? fmtDay(p.next_follow_up) : 'None'}
                  </span>
                </div>
              );
            })}
            <div className="tfoot">{rows.length} {rows.length === 1 ? 'person' : 'people'}</div>
          </div>
        )}
      </section>
      {adding && <AddDialog onClose={() => setAdding(false)} />}
    </div>
  );
}
