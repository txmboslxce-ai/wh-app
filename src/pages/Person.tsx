import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { PERSON_SELECT, toPerson } from '../lib/people';
import { companyIdFor, companyNames } from '../lib/companies';
import { daysAgo, fmtDay, fmtShort, initials, isOverdue, todayISO } from '../lib/dates';
import { KIND_LABEL, type Contact, type Note, type Person as P, type Reason } from '../lib/types';
import TagEditor from '../components/TagEditor';
import LogBox from '../components/LogBox';
import NoteList from '../components/NoteList';

type LeadRef = { id: string; role: string; status: string };

export default function Person() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const [p, setP] = useState<P | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [leads, setLeads] = useState<LeadRef[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);

  const load = useCallback(async () => {
    const [pr, cr, nr, lr] = await Promise.all([
      supabase.from('people').select(PERSON_SELECT).eq('id', id).single(),
      supabase.from('person_contact').select('*').eq('person_id', id).maybeSingle(),
      supabase.from('notes').select('*, lead:leads(id,role)').eq('person_id', id).order('occurred_on', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('lead_people').select('lead:leads(id,role,status)').eq('person_id', id),
    ]);
    if (pr.error) { setError(pr.error.message); return; }
    setP(toPerson(pr.data));
    setContact(cr.data);
    setNotes((nr.data || []) as Note[]);
    setLeads(((lr.data || []) as any[]).map((r) => r.lead).filter(Boolean));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function setNext(date: string | null) {
    setDateOpen(false);
    const { error } = await supabase.from('people').update({ next_follow_up: date }).eq('id', id);
    if (error) setError(error.message); else load();
  }

  if (error && !p) return <div className="wrap narrow"><div className="error">{error}</div></div>;
  if (!p) return <div className="wrap narrow small muted">Loading…</div>;

  const openLeads = leads.filter((l) => l.status === 'open');
  const nextLead = openLeads[0];
  const lastWhy = notes.find((n) => n.reason);
  const lastReason = (lastWhy?.reason || null) as Reason | null;
  const late = isOverdue(p.next_follow_up);

  return (
    <div className="wrap narrow">
      <div className="between small">
        <Link to="/people" className="muted">‹ People</Link>
        <button className="btn-link" onClick={() => setEditing(true)}>Edit</button>
      </div>

      <header className="between" style={{ gap: '16px 32px' }}>
        <div className="row" style={{ gap: 16, minWidth: 0 }}>
          <div className="avatar">{initials(p.full_name)}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div className="row" style={{ flexWrap: 'wrap', gap: '6px 12px' }}><h1>{p.full_name}</h1>{p.tags.some((t) => t.name === 'Client') && <span className="chip dark">Client</span>}</div>
            <div className="muted">
              {p.title}
              {p.title && p.company && ' at '}
              {p.company && <Link to={`/companies/${p.company.id}`}>{p.company.name}</Link>}
              {p.location && ` · ${p.location}`}
            </div>
            <TagEditor target={{ table: 'person_tags', column: 'person_id', id: p.id }} tags={p.tags}
              onChange={(tags) => setP({ ...p, tags })} />
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }} className="small">
          {p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}
          {p.phone && <a href={`tel:${p.phone.replace(/[^+\d]/g, '')}`}>{p.phone}</a>}
          {p.linkedin && <a href={p.linkedin.startsWith('http') ? p.linkedin : `https://${p.linkedin}`} target="_blank" rel="noreferrer">LinkedIn profile</a>}
        </div>
      </header>

      <div className="card bar">
        <section aria-label="Next follow-up" className="hl">
          <div className="label">Next follow-up</div>
          {dateOpen ? (
            <div className="row" style={{ gap: 6 }}>
              <input type="date" autoFocus className="select" aria-label="Next follow-up date" defaultValue={p.next_follow_up || ''} min={todayISO()}
                onChange={(e) => e.target.value && setNext(e.target.value)} />
              <button className="btn-link tiny" onClick={() => setNext(null)}>Clear</button>
            </div>
          ) : (
            <button className="value" onClick={() => setDateOpen(true)} aria-label="Change follow-up date"
              style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', color: late ? 'var(--warn)' : undefined }}>
              {p.next_follow_up ? fmtDay(p.next_follow_up) + (late ? ' · overdue' : '') : 'None set'} ▾
            </button>
          )}
          {nextLead && <Link className="tiny" to={`/leads?open=${nextLead.id}`}>re: {nextLead.role}</Link>}
        </section>
        <section aria-label="Last reached out">
          <div className="label">Last reached out</div>
          <div className="value">{contact?.last_reached_out ? fmtShort(contact.last_reached_out) : 'Never'}</div>
          {contact?.last_reached_out && <div className="tiny muted">{daysAgo(contact.last_reached_out)} · {KIND_LABEL[contact.last_reached_out_kind!]?.toLowerCase()}</div>}
        </section>
        <section aria-label="Last connected">
          <div className="label">Last connected</div>
          <div className="value">{contact?.last_connected ? fmtShort(contact.last_connected) : 'Never'}</div>
          {contact?.last_connected && <div className="tiny muted">{daysAgo(contact.last_connected)} · {KIND_LABEL[contact.last_connected_kind!]?.toLowerCase()}</div>}
        </section>
      </div>

      {error && <div className="error">{error}</div>}
      <LogBox key={p.id} personId={p.id} lastReason={lastReason} lastLinkId={lastWhy?.lead_id || lastWhy?.job_order_id || null} startMpc={params.get('mpc')} onSaved={load} />
      <NoteList notes={notes} onChanged={load} />

      {editing && <EditPerson person={p} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
    </div>
  );
}

function EditPerson({ person, onClose, onSaved }: { person: P; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    full_name: person.full_name, title: person.title || '', company: person.company?.name || '', location: person.location || '',
    email: person.email || '', phone: person.phone || '', linkedin: person.linkedin || '',
  });
  const [companies, setCompanies] = useState<string[]>([]);
  const [error, setError] = useState('');
  useEffect(() => { companyNames().then(setCompanies); }, []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    if (!f.full_name.trim()) { setError('Name is required.'); return; }
    try {
      const company_id = await companyIdFor(f.company);
      const { error } = await supabase.from('people').update({
        full_name: f.full_name.trim(), title: f.title.trim() || null, company_id, location: f.location.trim() || null,
        email: f.email.trim() || null, phone: f.phone.trim() || null, linkedin: f.linkedin.trim() || null,
      }).eq('id', person.id);
      if (error) throw error;
      onSaved();
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <div className="dialog-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Edit person">
        <h2>Edit</h2>
        <div className="field"><label htmlFor="e-name">Full name</label><input id="e-name" className="input" value={f.full_name} onChange={set('full_name')} /></div>
        <div className="grid2">
          <div className="field"><label htmlFor="e-title">Title</label><input id="e-title" className="input" value={f.title} onChange={set('title')} /></div>
          <div className="field"><label htmlFor="e-co">Company</label><input id="e-co" className="input" list="e-companies" value={f.company} onChange={set('company')} />
            <datalist id="e-companies">{companies.map((c) => <option key={c} value={c} />)}</datalist></div>
        </div>
        <div className="grid2">
          <div className="field"><label htmlFor="e-email">Email</label><input id="e-email" className="input" value={f.email} onChange={set('email')} /></div>
          <div className="field"><label htmlFor="e-phone">Phone</label><input id="e-phone" className="input" value={f.phone} onChange={set('phone')} /></div>
        </div>
        <div className="grid2">
          <div className="field"><label htmlFor="e-li">LinkedIn</label><input id="e-li" className="input" value={f.linkedin} onChange={set('linkedin')} /></div>
          <div className="field"><label htmlFor="e-loc">Location</label><input id="e-loc" className="input" value={f.location} onChange={set('location')} /></div>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn-link" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={save}>Save</button>
        </div>
      </div>
    </div>
  );
}
