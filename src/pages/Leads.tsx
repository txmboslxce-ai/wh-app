import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { chasing, contactMap, LEAD_SELECT, toLead, type LeadRow } from '../lib/data';
import { companyIdFor, companyNames } from '../lib/companies';
import { addDays, addWorkingDays, fmtDay, fmtShort, isOverdue, todayISO } from '../lib/dates';
import { KIND_LABEL, type Contact, type Note } from '../lib/types';
import Tabs from '../components/Tabs';
import TagEditor from '../components/TagEditor';
import PersonPicker, { type PickedPerson } from '../components/PersonPicker';
import Dialog from '../components/Dialog';

export default function Leads() {
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [contact, setContact] = useState<Record<string, Contact>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState<'open' | 'won' | 'closed'>('open');
  const [tag, setTag] = useState('');
  const [adding, setAdding] = useState(false);
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');

  const load = useCallback(async () => {
    const [l, cm] = await Promise.all([supabase.from('leads').select(LEAD_SELECT).order('opened_on', { ascending: false }), contactMap()]);
    if (l.error) setError(l.error.message);
    setLeads((l.data || []).map(toLead));
    setContact(cm);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const tagNames = useMemo(() => Array.from(new Set(leads.flatMap((l) => l.tags.map((t) => t.name)))).sort(), [leads]);
  const inStatus = leads.filter((l) => l.status === status && (!tag || l.tags.some((t) => t.name === tag)));
  const needs = inStatus.filter((l) => !chasing(l)?.next_follow_up);
  const chased = inStatus.filter((l) => chasing(l)?.next_follow_up)
    .sort((a, b) => chasing(a)!.next_follow_up!.localeCompare(chasing(b)!.next_follow_up!));

  async function setDate(personId: string | undefined, choice: string) {
    if (!personId || !choice) return;
    let d = choice;
    if (choice === 'tomorrow') d = addWorkingDays(todayISO(), 1);
    if (choice === 'week') d = addDays(todayISO(), 7);
    const { error } = await supabase.from('people').update({ next_follow_up: d }).eq('id', personId);
    if (error) setError(error.message); else load();
  }

  function group(title: string, list: LeadRow[], dated: boolean) {
    return (
      <section aria-label={title} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>{title} <span className="count">{list.length}</span></h2>
        {list.length === 0 ? <div className="empty">None.</div> : (
          <div className="card table">
            <div className="thead"><span className="cell-main">Lead</span><span style={{ width: 150 }}>Person</span><span style={{ width: 100 }}>Last contact</span><span style={{ width: 130 }}>Next follow-up</span></div>
            {list.map((l) => {
              const p = chasing(l);
              const c = p ? contact[p.id] : undefined;
              return (
                <div key={l.id} className="trow">
                  <div className="cell-main" style={{ whiteSpace: 'normal', minWidth: 0 }}>
                    <div className="row" style={{ gap: '4px 8px', flexWrap: 'wrap' }}>
                      <button onClick={() => setParams({ open: l.id })} style={{ background: 'none', border: 0, padding: 0, fontWeight: 600, color: 'var(--link)', textAlign: 'left' }}>{l.role}</button>
                      {l.company && <span className="small muted">· {l.company.name}</span>}
                      {l.tags.map((t) => <span key={t.id} className="chip sm">{t.name}</span>)}
                    </div>
                    {l.what_we_know && <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.what_we_know}</div>}
                  </div>
                  <span className="small" style={{ width: 150 }}>{p ? <Link to={`/people/${p.id}`}>{p.full_name}</Link> : <span className="faint">No person</span>}</span>
                  <span className="small" style={{ width: 100 }}>{c?.last_reached_out ? `${fmtShort(c.last_reached_out)}, ${KIND_LABEL[c.last_reached_out_kind!].toLowerCase()}` : <span className="faint">Never</span>}</span>
                  <span style={{ width: 130 }}>
                    {dated && p?.next_follow_up ? (
                      <span className={'small' + (isOverdue(p.next_follow_up) ? ' warn' : ' strong')}>{fmtDay(p.next_follow_up)}{isOverdue(p.next_follow_up) ? ' · overdue' : ''}</span>
                    ) : p ? (
                      <select aria-label="Set a follow-up date" className="select" style={{ borderColor: 'var(--warn)', color: 'var(--warn)', fontWeight: 600 }} value=""
                        onChange={(e) => setDate(p.id, e.target.value)}>
                        <option value="">Set date</option><option value="tomorrow">Tomorrow</option><option value="week">Next week</option>
                      </select>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  const current = leads.find((l) => l.id === openId);
  const counts = (s: string) => leads.filter((l) => l.status === s).length;

  return (
    <div className="wrap">
      <header className="between"><h1>Leads</h1><button className="btn" onClick={() => setAdding(true)}>+ Add lead</button></header>
      <Tabs value={status} onChange={(s) => setStatus(s as any)} items={[
        { key: 'open', label: 'Open', count: counts('open') }, { key: 'won', label: 'Won', count: counts('won') }, { key: 'closed', label: 'Closed', count: counts('closed') },
      ]} right={<select aria-label="Filter by tag" className="select bare" value={tag} onChange={(e) => setTag(e.target.value)}>
        <option value="">All tags</option>{tagNames.map((t) => <option key={t}>{t}</option>)}</select>} />
      {error && <div className="error">{error}</div>}
      {loading ? <div className="small muted">Loading…</div> : status === 'open' ? <>
        {group('Needs a follow-up date', needs, false)}
        {group('Being chased', chased, true)}
      </> : group(status === 'won' ? 'Won' : 'Closed', inStatus, true)}
      {current && <LeadPanel lead={current} onClose={() => setParams({})} onChanged={load} />}
      {adding && <AddLead onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); load().then(() => setParams({ open: id })); }} />}
    </div>
  );
}

function LeadPanel({ lead, onClose, onChanged }: { lead: LeadRow; onClose: () => void; onChanged: () => void }) {
  const [know, setKnow] = useState(lead.what_we_know || '');
  const [notes, setNotes] = useState<Note[]>([]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setKnow(lead.what_we_know || ''); }, [lead.id, lead.what_we_know]);
  useEffect(() => {
    supabase.from('notes').select('*, person:people!notes_person_id_fkey(id,full_name)').eq('lead_id', lead.id)
      .order('occurred_on', { ascending: false }).then(({ data }) => setNotes((data || []) as Note[]));
  }, [lead.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function run(p: PromiseLike<{ error: any }>) {
    const { error } = await p;
    if (error) setError(error.message); else onChanged();
  }
  async function setStatus(s: string) {
    if (s === 'won') {
      const { data, error } = await supabase.from('job_orders').insert({ role: lead.role, company_id: lead.company?.id || null, lead_id: lead.id, brief: lead.what_we_know, client_contact_id: chasing(lead)?.id || null }).select('id').single();
      if (error) { setError(error.message); return; }
      await run(supabase.from('leads').update({ status: 'won' }).eq('id', lead.id));
      window.location.assign(`/job-orders/${data.id}`);
      return;
    }
    run(supabase.from('leads').update({ status: s }).eq('id', lead.id));
  }
  const chaser = chasing(lead);

  return (
    <>
      <button className="scrim" aria-label="Close lead" onClick={onClose} />
      <aside className="panel" aria-label="Lead">
        <div className="between">
          <select aria-label="Status" value={lead.status} onChange={(e) => setStatus(e.target.value)}
            style={{ background: 'var(--navy)', color: 'var(--cream)', border: 0, borderRadius: 999, padding: '5px 12px', fontSize: 12, fontWeight: 500, minHeight: 32 }}>
            <option value="open">Open</option><option value="won">Won: make it a job order</option><option value="closed">Closed</option>
          </select>
          <button className="btn-link" aria-label="Close" onClick={onClose} style={{ fontSize: 20 }}>×</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 style={{ fontSize: 22 }}>{lead.role}</h2>
          <div className="small muted">{lead.company && <Link to={`/companies/${lead.company.id}`}>{lead.company.name}</Link>} · opened {fmtShort(lead.opened_on)}</div>
          <TagEditor target={{ table: 'lead_tags', column: 'lead_id', id: lead.id }} tags={lead.tags} onChange={() => onChanged()} />
        </div>
        <section aria-label="What we know" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="know" className="tiny muted">What we know</label>
          <textarea id="know" className="input" style={{ minHeight: 96, resize: 'vertical' }} value={know} onChange={(e) => setKnow(e.target.value)}
            onBlur={() => know !== (lead.what_we_know || '') && run(supabase.from('leads').update({ what_we_know: know || null }).eq('id', lead.id))} />
        </section>
        <section aria-label="People" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="tiny muted">People</div>
          <div className="card table">
            {lead.people.map((lp) => (
              <div key={lp.person_id} className="trow" style={{ flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link to={`/people/${lp.person.id}`} style={{ fontWeight: 600 }}>{lp.person.full_name}</Link>
                  {lp.person.id === chaser?.id ? <span className="chip sm dark" style={{ marginLeft: 6 }}>Chasing</span>
                    : <button className="btn-link tiny" onClick={async () => {
                        await supabase.from('lead_people').update({ is_chasing: false }).eq('lead_id', lead.id);
                        run(supabase.from('lead_people').update({ is_chasing: true }).eq('lead_id', lead.id).eq('person_id', lp.person_id));
                      }}>Chase this person</button>}
                  {lp.person.title && <div className="tiny muted">{lp.person.title}</div>}
                </div>
                {lp.person.id === chaser?.id && <span className={'tiny' + (!lp.person.next_follow_up || isOverdue(lp.person.next_follow_up) ? ' warn' : ' strong')}>
                  {lp.person.next_follow_up ? `Next: ${fmtDay(lp.person.next_follow_up)}` : 'No follow-up date'}</span>}
                <button className="btn-link tiny" aria-label={`Remove ${lp.person.full_name}`} onClick={() => run(supabase.from('lead_people').delete().eq('lead_id', lead.id).eq('person_id', lp.person_id))}>Remove</button>
              </div>
            ))}
            <div style={{ padding: '6px 12px' }}>
              {adding ? <PersonPicker exclude={lead.people.map((p) => p.person_id)} onPick={(p) => {
                setAdding(false);
                run(supabase.from('lead_people').insert({ lead_id: lead.id, person_id: p.id, is_chasing: lead.people.length === 0 }));
              }} /> : <button className="btn-link" onClick={() => setAdding(true)}>+ Add person</button>}
            </div>
          </div>
        </section>
        <section aria-label="Notes about this lead" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="between"><div className="tiny muted">Notes about this lead</div>
            {chaser && <Link className="tiny" to={`/people/${chaser.id}`}>Log a note on their page</Link>}</div>
          {notes.length === 0 ? <div className="tiny faint">None yet. Notes logged on a person with "About" set to this lead show here.</div>
            : notes.map((n) => (
              <article key={n.id} className="note">
                <div className="meta"><span className="kind">{KIND_LABEL[n.kind]} · {fmtShort(n.occurred_on)}</span>{n.person && <span>· {n.person.full_name}</span>}</div>
                <div className="body small">{n.body}</div>
              </article>
            ))}
        </section>
        {error && <div className="error">{error}</div>}
      </aside>
    </>
  );
}

function AddLead({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const [role, setRole] = useState('');
  const [company, setCompany] = useState('');
  const [know, setKnow] = useState('');
  const [person, setPerson] = useState<PickedPerson | null>(null);
  const [companies, setCompanies] = useState<string[]>([]);
  const [error, setError] = useState('');
  useEffect(() => { companyNames().then(setCompanies); }, []);

  async function save() {
    if (!role.trim()) { setError('Add the role.'); return; }
    if (!person) { setError('A lead needs a person to follow up with.'); return; }
    try {
      const company_id = await companyIdFor(company || person.company?.name || '');
      const { data, error } = await supabase.from('leads').insert({ role: role.trim(), company_id, what_we_know: know.trim() || null }).select('id').single();
      if (error) throw error;
      const { error: e2 } = await supabase.from('lead_people').insert({ lead_id: data.id, person_id: person.id, is_chasing: true });
      if (e2) throw e2;
      onAdded(data.id);
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <Dialog title="Add lead" onClose={onClose}>
      <div className="field"><label htmlFor="ld-role">Role</label><input id="ld-role" className="input" autoFocus value={role} onChange={(e) => setRole(e.target.value)} /></div>
      <div className="field"><label>Person to follow up with</label>
        {person ? <div className="row small"><strong>{person.full_name}</strong><span className="muted">{person.company?.name}</span><button className="btn-link" onClick={() => setPerson(null)}>Change</button></div>
          : <PersonPicker onPick={(p) => { setPerson(p); if (!company && p.company) setCompany(p.company.name); }} />}</div>
      <div className="field"><label htmlFor="ld-co">Company</label><input id="ld-co" className="input" list="ld-companies" value={company} onChange={(e) => setCompany(e.target.value)} />
        <datalist id="ld-companies">{companies.map((c) => <option key={c} value={c} />)}</datalist></div>
      <div className="field"><label htmlFor="ld-know">What we know</label><textarea id="ld-know" className="input" style={{ minHeight: 80 }} value={know} onChange={(e) => setKnow(e.target.value)} /></div>
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn-link" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Add lead</button></div>
    </Dialog>
  );
}
