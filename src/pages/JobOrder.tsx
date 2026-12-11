import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { JOB_STATUS_LABEL, PHASES, STAGES, STAGE_LABEL, phaseOf, type Stage } from '../lib/data';
import { companyIdFor } from '../lib/companies';
import { fmtShort, isOverdue, todayISO } from '../lib/dates';
import { KIND_LABEL, tagsOf, type Note, type Tag } from '../lib/types';
import Tabs from '../components/Tabs';
import TagEditor from '../components/TagEditor';
import PersonPicker from '../components/PersonPicker';
import Dialog from '../components/Dialog';
import NoteList from '../components/NoteList';
import { BriefPanel, JdPanel } from '../components/JobPanels';

type Job = {
  id: string; role: string; status: string; location: string | null; fee: string | null; fee_note: string | null; salary: string | null; salary_note: string | null;
  brief: string | null; full_brief: string | null; jd_text: string | null; jd_file_path: string | null; jd_file_name: string | null; client_follow_up: string | null; client_follow_up_reason: string | null; opened_on: string;
  company: { id: string; name: string } | null; contact: { id: string; full_name: string; title: string | null } | null; tags: Tag[];
};
type Cand = { person_id: string; stage: Stage; next_follow_up: string | null; person: { id: string; full_name: string; title: string | null; company: { name: string } | null } };

export default function JobOrder() {
  const { id = '' } = useParams();
  const [job, setJob] = useState<Job | null>(null);
  const [cands, setCands] = useState<Cand[]>([]);
  const [last, setLast] = useState<Record<string, Note>>({});
  const [notes, setNotes] = useState<Note[]>([]);
  const [picked, setTab] = useState('');
  const [brief, setBrief] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const panel = params.get('panel');
  const openPanel = (p: string | null) => setParams(p ? { panel: p } : {}, { replace: true });

  const load = useCallback(async () => {
    const [j, c, n] = await Promise.all([
      supabase.from('job_orders').select('*, company:companies(id,name), contact:people!job_orders_client_contact_id_fkey(id,full_name,title), job_order_tags(tag:tags(id,name))').eq('id', id).single(),
      supabase.from('job_order_candidates').select('person_id,stage,next_follow_up,person:people(id,full_name,title,company:companies(name))').eq('job_order_id', id),
      supabase.from('notes').select('*, person:people!notes_person_id_fkey(id,full_name)').eq('job_order_id', id).order('occurred_on', { ascending: false }).order('created_at', { ascending: false }),
    ]);
    if (j.error) { setError(j.error.message); return; }
    const jo = { ...(j.data as any), tags: tagsOf((j.data as any).job_order_tags) } as Job;
    setJob(jo); setBrief(jo.brief || '');
    const cs = (c.data || []) as any[] as Cand[];
    setCands(cs);
    setNotes((n.data || []) as Note[]);
    if (cs.length) {
      const { data } = await supabase.from('notes').select('id,person_id,kind,occurred_on,created_at').in('person_id', cs.map((x) => x.person_id)).order('occurred_on', { ascending: false });
      const m: Record<string, Note> = {};
      (data || []).forEach((x: any) => { if (!m[x.person_id]) m[x.person_id] = x; });
      setLast(m);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function run(p: PromiseLike<{ error: any }>) { const { error } = await p; if (error) setError(error.message); else load(); }
  const upd = (patch: Record<string, unknown>) => run(supabase.from('job_orders').update(patch).eq('id', id));
  const updCand = (pid: string, patch: Record<string, unknown>) => run(supabase.from('job_order_candidates').update(patch).eq('job_order_id', id).eq('person_id', pid));

  if (!job) return <div className="wrap">{error ? <div className="error">{error}</div> : <span className="small muted">Loading…</span>}</div>;

  // Open on the furthest phase that has anyone in it, unless a tab was picked.
  const tab = picked || ['client', 'screening', 'sourcing'].find((k) => cands.some((c) => phaseOf(c.stage) === k)) || 'sourcing';
  const tabs = PHASES.map((p) => ({ key: p.key, label: p.label, count: cands.filter((c) => phaseOf(c.stage) === p.key).length }));
  const order = (s: Stage) => -STAGES.indexOf(s); // furthest along first
  const shown = cands.filter((c) => phaseOf(c.stage) === tab).sort((a, b) => order(a.stage) - order(b.stage) || a.person.full_name.localeCompare(b.person.full_name));
  const late = isOverdue(job.client_follow_up);

  return (
    <div className="wrap">
      <div className="between small"><Link to="/job-orders" className="muted">‹ Job orders</Link><button className="btn-link" onClick={() => setEditing(true)}>Edit</button></div>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: '6px 12px' }}>
          <h1>{job.role}</h1>
          <select aria-label="Status" value={job.status} onChange={(e) => upd({ status: e.target.value })}
            style={{ background: 'var(--navy)', color: 'var(--cream)', border: 0, borderRadius: 999, padding: '4px 12px', fontSize: 12, fontWeight: 500, minHeight: 30 }}>
            {Object.entries(JOB_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="muted">{job.company && <Link to={`/companies/${job.company.id}`}>{job.company.name}</Link>}{job.location && ` · ${job.location}`} · opened {fmtShort(job.opened_on)}</div>
        <TagEditor target={{ table: 'job_order_tags', column: 'job_order_id', id: job.id }} tags={job.tags} onChange={(tags) => setJob({ ...job, tags })} />
        <div className="row" style={{ gap: 8, marginTop: 6 }}>
          <button className="btn-ghost" onClick={() => openPanel('brief')}>Brief{!job.full_brief && <span className="faint"> · empty</span>}</button>
          <button className="btn-ghost" onClick={() => openPanel('jd')}>Job description{!job.jd_text && !job.jd_file_path && <span className="faint"> · empty</span>}</button>
        </div>
      </header>

      <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', overflow: 'hidden' }}>
        <section style={{ padding: '12px 16px' }}>
          <div className="tiny muted">Client contact</div>
          {job.contact ? <><Link to={`/people/${job.contact.id}`} style={{ fontWeight: 600 }}>{job.contact.full_name}</Link><div className="tiny muted">{job.contact.title}</div></> : <div className="faint">None</div>}
        </section>
        <section style={{ padding: '12px 16px', background: 'var(--cream)' }}>
          <label className="tiny muted" htmlFor="cfu">Client follow-up</label>
          <input id="cfu" type="date" className="select" style={{ display: 'block', fontWeight: 600, color: late ? 'var(--warn)' : 'var(--navy)', background: 'transparent', border: 0, padding: 0, minHeight: 26 }}
            value={job.client_follow_up || ''} onChange={(e) => upd({ client_follow_up: e.target.value || null })} />
          <input className="tiny" aria-label="What the follow-up is about" placeholder="What about?" defaultValue={job.client_follow_up_reason || ''}
            style={{ border: 0, background: 'transparent', padding: 0, color: 'var(--muted)', width: '100%' }}
            onBlur={(e) => e.target.value !== (job.client_follow_up_reason || '') && upd({ client_follow_up_reason: e.target.value || null })} />
        </section>
        <section style={{ padding: '12px 16px' }}><div className="tiny muted">Fee</div><div className="strong">{job.fee || '—'}</div>{job.fee_note && <div className="tiny muted">{job.fee_note}</div>}</section>
        <section style={{ padding: '12px 16px' }}><div className="tiny muted">Salary</div><div className="strong">{job.salary || '—'}</div>{job.salary_note && <div className="tiny muted">{job.salary_note}</div>}</section>
      </div>

      <section aria-label="Important notes" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Important notes</h2>
        <textarea aria-label="Important notes" className="input" style={{ minHeight: 72, resize: 'vertical' }} placeholder="What you need in front of you: deal-breakers, client quirks, deadlines" value={brief}
          onChange={(e) => setBrief(e.target.value)} onBlur={() => brief !== (job.brief || '') && upd({ brief: brief || null })} />
      </section>

      <section aria-label="Candidates" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="between"><h2>Candidates <span className="count">{cands.length}</span></h2>
          <button className="btn-ghost" onClick={() => setAdding(!adding)}>{adding ? 'Done' : '+ Add candidate'}</button></div>
        {adding && <div className="card" style={{ padding: 12 }}><PersonPicker placeholder="Search people to add" exclude={cands.map((c) => c.person_id)}
          onPick={(p) => run(supabase.from('job_order_candidates').insert({ job_order_id: id, person_id: p.id }))} /></div>}
        <Tabs items={tabs} value={tab} onChange={setTab} />
        {shown.length === 0 ? <div className="empty">No candidates here.</div> : (
          <div className="card table">
            <div className="thead"><span className="cell-main">Candidate</span><span style={{ width: 140 }}>Stage</span><span style={{ width: 104 }}>Last action</span><span style={{ width: 140 }}>Follow-up</span><span style={{ width: 52 }} /></div>
            {shown.map((c) => {
              const l = last[c.person_id];
              return (
                <div key={c.person_id} className="trow cand">
                  <div className="cell-main"><Link to={`/people/${c.person.id}`} style={{ fontWeight: 600 }}>{c.person.full_name}</Link>
                    <span className="small muted"> · {[c.person.title, c.person.company?.name].filter(Boolean).join(', ')}</span></div>
                  <select aria-label="Stage" className="select" style={{ width: 140 }} value={c.stage} onChange={(e) => updCand(c.person_id, { stage: e.target.value })}>
                    {PHASES.map((p) => <optgroup key={p.key} label={p.label}>{p.stages.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</optgroup>)}
                  </select>
                  <span className="tiny faint" style={{ width: 104 }}>{l ? `${KIND_LABEL[l.kind]} ${fmtShort(l.occurred_on)}` : 'Nothing logged'}</span>
                  <input type="date" aria-label="Candidate follow-up" className="select" style={{ width: 140, color: isOverdue(c.next_follow_up) ? 'var(--warn)' : undefined }}
                    value={c.next_follow_up || ''} min={todayISO()} onChange={(e) => updCand(c.person_id, { next_follow_up: e.target.value || null })} />
                  <Link to={`/people/${c.person.id}`} className="btn" style={{ width: 52, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', padding: 0 }}>Log</Link>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section aria-label="Notes" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Notes <span className="count">{notes.length}</span></h2>
        <div className="card logbox">
          <textarea aria-label="Job order note" style={{ minHeight: 44 }} placeholder="Add a note about this job order…" value={body} onChange={(e) => setBody(e.target.value)} />
          <div className="controls"><span style={{ flex: 1 }} /><button className="btn" disabled={!body.trim()}
            onClick={async () => { await run(supabase.from('notes').insert({ job_order_id: id, kind: 'note', body: body.trim() })); setBody(''); }}>Save</button></div>
        </div>
        <NoteList notes={notes} onChanged={load} />
      </section>
      {error && <div className="error">{error}</div>}
      {editing && <EditJob job={job} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
      {panel === 'brief' && <BriefPanel job={job} onClose={() => openPanel(null)} onSaved={load} />}
      {panel === 'jd' && <JdPanel job={job} onClose={() => openPanel(null)} onSaved={load} />}
    </div>
  );
}

function EditJob({ job, onClose, onSaved }: { job: Job; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ role: job.role, company: job.company?.name || '', location: job.location || '', fee: job.fee || '', fee_note: job.fee_note || '', salary: job.salary || '', salary_note: job.salary_note || '' });
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function save() {
    try {
      const company_id = await companyIdFor(f.company);
      const { error } = await supabase.from('job_orders').update({
        role: f.role.trim() || job.role, company_id, location: f.location || null, fee: f.fee || null, fee_note: f.fee_note || null, salary: f.salary || null, salary_note: f.salary_note || null,
      }).eq('id', job.id);
      if (error) throw error;
      onSaved();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Dialog title="Edit job order" onClose={onClose}>
      <div className="field"><label htmlFor="ej-role">Role</label><input id="ej-role" className="input" value={f.role} onChange={set('role')} /></div>
      <div className="grid2">
        <div className="field"><label htmlFor="ej-co">Company</label><input id="ej-co" className="input" value={f.company} onChange={set('company')} /></div>
        <div className="field"><label htmlFor="ej-loc">Location</label><input id="ej-loc" className="input" value={f.location} onChange={set('location')} /></div>
      </div>
      <div className="grid2">
        <div className="field"><label htmlFor="ej-fee">Fee</label><input id="ej-fee" className="input" value={f.fee} onChange={set('fee')} /></div>
        <div className="field"><label htmlFor="ej-fn">Fee note</label><input id="ej-fn" className="input" placeholder="First third invoiced 20 Nov" value={f.fee_note} onChange={set('fee_note')} /></div>
      </div>
      <div className="grid2">
        <div className="field"><label htmlFor="ej-sal">Salary</label><input id="ej-sal" className="input" value={f.salary} onChange={set('salary')} /></div>
        <div className="field"><label htmlFor="ej-sn">Salary note</label><input id="ej-sn" className="input" placeholder="Plus 20% bonus" value={f.salary_note} onChange={set('salary_note')} /></div>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn-link" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Save</button></div>
    </Dialog>
  );
}
