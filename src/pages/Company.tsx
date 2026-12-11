import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { contactMap, JOB_STATUS_LABEL } from '../lib/data';
import { fmtDay, fmtShort, initials, isOverdue } from '../lib/dates';
import { tagsOf, WORK_TAGS, type Contact, type Note, type Tag } from '../lib/types';
import TagEditor from '../components/TagEditor';
import NoteList from '../components/NoteList';
import Dialog from '../components/Dialog';

type Co = { id: string; name: string; location: string | null; website: string | null; linkedin: string | null; tags: Tag[] };
type Ppl = { id: string; full_name: string; title: string | null; next_follow_up: string | null; tags: Tag[] };

export default function Company() {
  const { id = '' } = useParams();
  const [co, setCo] = useState<Co | null>(null);
  const [people, setPeople] = useState<Ppl[]>([]);
  const [contact, setContact] = useState<Record<string, Contact>>({});
  const [leads, setLeads] = useState<{ id: string; role: string; what_we_know: string | null; opened_on: string; person: string | null }[]>([]);
  const [jobs, setJobs] = useState<{ id: string; role: string; status: string }[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [all, setAll] = useState(false);
  const [body, setBody] = useState('');
  const [pin, setPin] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [c, p, l, j, n, cm] = await Promise.all([
      supabase.from('companies').select('id,name,location,website,linkedin,company_tags(tag:tags(id,name))').eq('id', id).single(),
      supabase.from('people').select('id,full_name,title,next_follow_up,person_tags(tag:tags(id,name))').eq('company_id', id),
      supabase.from('leads').select('id,role,what_we_know,opened_on,lead_people(is_chasing,person:people(full_name))').eq('company_id', id).eq('status', 'open'),
      supabase.from('job_orders').select('id,role,status').eq('company_id', id).order('opened_on', { ascending: false }),
      supabase.from('notes').select('*, lead:leads(id,role)').eq('company_id', id),
      contactMap(),
    ]);
    const pids = ((p.data || []) as any[]).map((x) => x.id);
    const pn = pids.length
      ? await supabase.from('notes').select('*, person:people!notes_person_id_fkey(id,full_name), lead:leads(id,role)').in('person_id', pids)
      : { data: [] as any[], error: null };
    if (c.error) { setError(c.error.message); return; }
    setCo({ ...(c.data as any), tags: tagsOf((c.data as any).company_tags) });
    setPeople(((p.data || []) as any[]).map((x) => ({ ...x, tags: tagsOf(x.person_tags) })));
    setLeads(((l.data || []) as any[]).map((x) => ({ ...x, person: (x.lead_people.find((y: any) => y.is_chasing) || x.lead_people[0])?.person?.full_name || null })));
    setJobs(j.data || []);
    if (n.error || pn.error) setError((n.error || pn.error)!.message);
    const merged = [...((n.data || []) as Note[]), ...((pn.data || []) as Note[])];
    merged.sort((x, y) => y.occurred_on.localeCompare(x.occurred_on) || y.created_at.localeCompare(x.created_at));
    setNotes(merged);
    setContact(cm);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function addNote() {
    if (!body.trim()) return;
    const { error } = await supabase.from('notes').insert({ company_id: id, kind: 'note', body: body.trim(), pinned: pin });
    if (error) { setError(error.message); return; }
    setBody(''); setPin(false); load();
  }

  if (!co) return <div className="wrap narrow">{error ? <div className="error">{error}</div> : <span className="small muted">Loading…</span>}</div>;

  const sorted = [...people].sort((a, b) => (a.next_follow_up || '9999').localeCompare(b.next_follow_up || '9999') || a.full_name.localeCompare(b.full_name));
  const shown = all ? sorted : sorted.slice(0, 5);
  const next = sorted.find((p) => p.next_follow_up);
  const connected = people.map((p) => contact[p.id]?.last_connected).filter(Boolean).sort().pop();
  const pinned = notes.filter((n) => n.pinned && !n.person_id);
  const isClient = co.tags.some((t) => t.name === 'Client');

  return (
    <div className="wrap narrow">
      <div className="between small"><Link to="/companies" className="muted">‹ Companies</Link><button className="btn-link" onClick={() => setEditing(true)}>Edit</button></div>
      <header className="between" style={{ gap: '16px 32px' }}>
        <div className="row" style={{ gap: 16, minWidth: 0 }}>
          <div className="avatar square">{initials(co.name)}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div className="row" style={{ flexWrap: 'wrap', gap: '6px 12px' }}><h1>{co.name}</h1>{isClient && <span className="chip dark">Client</span>}</div>
            {co.location && <div className="muted">{co.location}</div>}
            <TagEditor target={{ table: 'company_tags', column: 'company_id', id: co.id }} tags={co.tags} onChange={(tags) => setCo({ ...co, tags })} />
          </div>
        </div>
        <div className="small" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {co.website && <a href={co.website.startsWith('http') ? co.website : `https://${co.website}`} target="_blank" rel="noreferrer">{co.website.replace(/^https?:\/\//, '')}</a>}
          {co.linkedin && <a href={co.linkedin.startsWith('http') ? co.linkedin : `https://${co.linkedin}`} target="_blank" rel="noreferrer">LinkedIn page</a>}
        </div>
      </header>

      <div className="small muted" style={{ marginTop: -8 }}>
        {next ? <>Next: <span className={isOverdue(next.next_follow_up) ? 'warn' : 'strong'}>{fmtDay(next.next_follow_up)}</span> with <Link to={`/people/${next.id}`}>{next.full_name}</Link></> : 'No follow-ups set'}
        {connected && <> · Last connected {fmtShort(connected)}</>}
      </div>

      {pinned.map((n) => (
        <section key={n.id} aria-label="Pinned note" className="card" style={{ background: 'var(--cream)', borderColor: 'var(--cream-line)', padding: '12px 16px' }}>
          <div className="tiny muted">Pinned · {fmtShort(n.occurred_on)}</div><div style={{ whiteSpace: 'pre-wrap' }}>{n.body}</div>
        </section>
      ))}
      {error && <div className="error">{error}</div>}

      {leads.length > 0 && (
        <section aria-label="Leads" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Leads <span className="count">{leads.length}</span></h2>
          <div className="card table">
            {leads.map((l) => (
              <div key={l.id} className="trow">
                <div className="cell-main" style={{ whiteSpace: 'normal' }}>
                  <Link to={`/leads?open=${l.id}`} style={{ fontWeight: 600 }}>{l.role}</Link>
                  {l.what_we_know && <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.what_we_know}</div>}
                </div>
                <span className="small" style={{ width: 160 }}>{l.person}</span>
                <span className="small muted" style={{ width: 120 }}>Open · since {fmtShort(l.opened_on)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section aria-label="People" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>People <span className="count">{people.length}</span></h2>
        {people.length === 0 ? <div className="empty">No people at this company yet. Add someone and set their company to {co.name}.</div> : (
          <div className="card table">
            <div className="thead"><span className="cell-main">Name</span><span style={{ width: 100 }}>Last contact</span><span style={{ width: 112 }}>Next follow-up</span></div>
            {shown.map((p) => {
              const tag = p.tags.find((t) => WORK_TAGS.includes(t.name)) || p.tags[0];
              const last = contact[p.id]?.last_reached_out;
              return (
                <div key={p.id} className="trow">
                  <div className="cell-main"><Link to={`/people/${p.id}`} style={{ fontWeight: 600 }}>{p.full_name}</Link>
                    {tag && <span className="chip sm" style={{ marginLeft: 6 }}>{tag.name}</span>}
                    {p.title && <span className="small faint"> · {p.title}</span>}</div>
                  <span className="small" style={{ width: 100, color: last ? 'var(--ink-2)' : 'var(--ghost)' }}><span className="m-only">Last </span>{last ? fmtShort(last) : 'Never'}</span>
                  <span className={'small' + (isOverdue(p.next_follow_up) ? ' warn' : '')} style={{ width: 112, ...(p.next_follow_up ? {} : { color: 'var(--ghost)' }) }}><span className="m-only">Next </span>{p.next_follow_up ? fmtDay(p.next_follow_up) : 'None'}</span>
                </div>
              );
            })}
            {people.length > 5 && <div className="tfoot"><button className="btn-link" style={{ color: 'var(--link)' }} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${people.length}`}</button></div>}
          </div>
        )}
      </section>

      {jobs.length > 0 && (
        <section aria-label="Job orders" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2>Job orders <span className="count">{jobs.length}</span></h2>
          <div className="card table">
            {jobs.map((j) => (
              <div key={j.id} className="trow"><div className="cell-main"><Link to={`/job-orders/${j.id}`} style={{ fontWeight: 600 }}>{j.role}</Link></div>
                <span className="small muted">{JOB_STATUS_LABEL[j.status]}</span></div>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Company notes" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Notes <span className="count">{notes.length}</span></h2>
        <div className="card logbox">
          <label htmlFor="cnote" className="sr">Company note</label>
          <textarea id="cnote" style={{ minHeight: 48 }} placeholder={`Add a note about ${co.name}…`} value={body} onChange={(e) => setBody(e.target.value)} />
          <div className="controls">
            <label className="small muted row" style={{ gap: 6 }}><input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} /> Pin to top</label>
            <span style={{ flex: 1 }} /><button className="btn" onClick={addNote} disabled={!body.trim()}>Save</button>
          </div>
        </div>
        <NoteList notes={notes} showWho onChanged={load} />
      </section>

      {editing && <EditCompany co={co} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
    </div>
  );
}

function EditCompany({ co, onClose, onSaved }: { co: Co; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: co.name, location: co.location || '', website: co.website || '', linkedin: co.linkedin || '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function save() {
    if (!f.name.trim()) { setError('Name is required.'); return; }
    const { error } = await supabase.from('companies').update({ name: f.name.trim(), location: f.location.trim() || null, website: f.website.trim() || null, linkedin: f.linkedin.trim() || null }).eq('id', co.id);
    if (error) setError(error.message); else onSaved();
  }
  return (
    <Dialog title="Edit company" onClose={onClose}>
      <div className="field"><label htmlFor="ec-name">Name</label><input id="ec-name" className="input" value={f.name} onChange={set('name')} /></div>
      <div className="field"><label htmlFor="ec-loc">Location</label><input id="ec-loc" className="input" value={f.location} onChange={set('location')} /></div>
      <div className="grid2">
        <div className="field"><label htmlFor="ec-web">Website</label><input id="ec-web" className="input" value={f.website} onChange={set('website')} /></div>
        <div className="field"><label htmlFor="ec-li">LinkedIn</label><input id="ec-li" className="input" value={f.linkedin} onChange={set('linkedin')} /></div>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn-link" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></div>
    </Dialog>
  );
}
