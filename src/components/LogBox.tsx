import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { todayISO, addDays } from '../lib/dates';
import { KIND_GROUPS, KIND_LABEL, REASON_GROUPS, REASON_LABEL, REPLY_KINDS, type NoteKind, type Reason } from '../lib/types';
import FollowUpSelect, { resolveFollowUp, type FollowUpChoice } from './FollowUpSelect';

// A lead or job order a note can be linked to. `mine` means this person is already on it.
type LinkOpt = { id: string; role: string; label: string; mine: boolean };

const label = (role: string, company?: { name: string } | null) => (company?.name ? `${role} · ${company.name}` : role);
const mineFirst = (a: LinkOpt, b: LinkOpt) => Number(b.mine) - Number(a.mine);
// Start on the lead or job order from last time if it is still open, else the only one this person is on.
const startOn = (opts: LinkOpt[], lastId?: string | null) => {
  if (lastId && opts.some((o) => o.id === lastId)) return lastId;
  const mine = opts.filter((o) => o.mine);
  return mine.length === 1 ? mine[0].id : '';
};

/** Log a touch on a person, and set (or clear) their next follow-up in the same step. */
export default function LogBox({ personId, lastReason, lastLinkId, startMpc, onSaved }: {
  personId: string;
  lastReason?: Reason | null;
  lastLinkId?: string | null;
  /** Arriving from the MPCs page: start on reason MPC with this candidate picked. */
  startMpc?: string | null;
  onSaved: () => void;
}) {
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<NoteKind>(startMpc ? 'email' : 'call');
  const [reason, setReason] = useState<Reason | ''>(startMpc ? 'mpc' : lastReason || '');
  const [mpcs, setMpcs] = useState<{ id: string; name: string }[]>([]);
  const [mpcId, setMpcId] = useState(startMpc || '');
  const [detail, setDetail] = useState('');
  const [fu, setFu] = useState<FollowUpChoice>('none');
  const [picked, setPicked] = useState('');
  const [more, setMore] = useState(false);
  const [when, setWhen] = useState(todayISO());
  const [leads, setLeads] = useState<LinkOpt[]>([]);
  const [jobs, setJobs] = useState<LinkOpt[]>([]);
  const [leadId, setLeadId] = useState('');
  const [jobId, setJobId] = useState('');
  const [replied, setReplied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Open leads and job orders this note could be about.
  useEffect(() => {
    let live = true;
    (async () => {
      const [on, ls, js, mp] = await Promise.all([
        supabase.from('lead_people').select('lead_id').eq('person_id', personId),
        supabase.from('leads').select('id,role,company:companies(name)').eq('status', 'open').order('opened_on', { ascending: false }),
        supabase.from('job_orders').select('id,role,client_contact_id,company:companies(name),job_order_candidates(person_id)')
          .in('status', ['open', 'on_hold']).order('opened_on', { ascending: false }),
        supabase.from('tags').select('person_tags(person:people(id,full_name))').ilike('name', 'MPC').maybeSingle(),
      ]);
      if (!live) return;
      const onLead = new Set(((on.data || []) as any[]).map((r) => r.lead_id));
      const l: LinkOpt[] = ((ls.data || []) as any[])
        .map((r) => ({ id: r.id, role: r.role, label: label(r.role, r.company), mine: onLead.has(r.id) })).sort(mineFirst);
      const j: LinkOpt[] = ((js.data || []) as any[]).map((r) => ({
        id: r.id, role: r.role, label: label(r.role, r.company),
        mine: r.client_contact_id === personId || (r.job_order_candidates || []).some((c: any) => c.person_id === personId),
      })).sort(mineFirst);
      setMpcs(((((mp.data as any)?.person_tags || []) as any[]).map((r) => r.person).filter((p) => p && p.id !== personId)
        .map((p) => ({ id: p.id, name: p.full_name })) as { id: string; name: string }[]).sort((a, b) => a.name.localeCompare(b.name)));
      setLeads(l); setJobs(j);
      setLeadId(startOn(l, lastLinkId)); setJobId(startOn(j, lastLinkId));
    })();
    return () => { live = false; };
  }, [personId, lastLinkId]);

  async function save() {
    if (!body.trim()) { setError('Write a note first.'); return; }
    if (fu === 'pick' && !picked) { setError('Pick a follow-up date, or choose No follow-up.'); return; }
    if (reason === 'mpc' && mpcs.length > 0 && !mpcs.some((m) => m.id === mpcId)) { setError('Pick the candidate you marketed. If they are not listed, tag them MPC first.'); return; }
    setSaving(true); setError('');
    const lead = reason === 'lead' ? leads.find((l) => l.id === leadId) : undefined;
    const job = reason === 'search' ? jobs.find((j) => j.id === jobId) : undefined;
    const linked = reason === 'lead' || reason === 'search';
    const mpc = reason === 'mpc' ? mpcs.find((m) => m.id === mpcId) : undefined;
    const { error: e1 } = await supabase.from('notes').insert({
      person_id: personId, kind, body: body.trim(), occurred_on: when,
      reason: reason || null, reason_detail: linked ? (lead || job)?.role || null : mpc?.name || detail.trim() || null,
      lead_id: lead?.id || null, job_order_id: job?.id || null, about_person_id: mpc?.id || null, connected: replied,
    });
    if (e1) { setSaving(false); setError(e1.message); return; }
    // Reaching out about a search puts the person on it as Contacted (or moves them up from Identified or Maybe).
    if (job && kind !== 'note' && kind !== 'meeting') {
      await supabase.from('job_order_candidates').upsert({ job_order_id: job.id, person_id: personId, stage: 'contacted' }, { onConflict: 'job_order_id,person_id', ignoreDuplicates: true });
      await supabase.from('job_order_candidates').update({ stage: 'contacted' }).eq('job_order_id', job.id).eq('person_id', personId).in('stage', ['identified', 'maybe']);
    }
    const { error: e2 } = await supabase.from('people').update({ next_follow_up: resolveFollowUp(fu, picked) }).eq('id', personId);
    setSaving(false);
    if (e2) { setError(e2.message); return; }
    setBody(''); setDetail(''); setFu('none'); setPicked(''); setMore(false); setWhen(todayISO()); setReplied(false);
    onSaved();
  }

  // The "which one" picker shown beside the reason for Lead and Search.
  function linkPicker(opts: LinkOpt[], value: string, onChange: (id: string) => void, what: string) {
    if (!opts.length) return <span className="tiny muted">No open {what}s</span>;
    const mine = opts.filter((o) => o.mine);
    const rest = opts.filter((o) => !o.mine);
    const row = (o: LinkOpt) => <option key={o.id} value={o.id}>{o.label}</option>;
    return (
      <select className="select" aria-label={`Which ${what}`} value={value} onChange={(e) => onChange(e.target.value)} style={{ maxWidth: 240 }}>
        <option value="">Which {what}?</option>
        {mine.length > 0 && rest.length > 0
          ? <><optgroup label="This person">{mine.map(row)}</optgroup><optgroup label="Others">{rest.map(row)}</optgroup></>
          : opts.map(row)}
      </select>
    );
  }

  return (
    <section aria-label="Log an update" className="card logbox">
      <label htmlFor="note-body" className="sr">Note</label>
      <textarea id="note-body" placeholder="What happened? Type or dictate…" value={body}
        onChange={(e) => { setBody(e.target.value); setError(''); }}
        onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') save(); }} />
      {more && (
        <div className="controls">
          <label className="tiny muted" htmlFor="note-when">Happened</label>
          <input id="note-when" type="date" className="select" value={when} max={todayISO()} min={addDays(todayISO(), -365)}
            onChange={(e) => setWhen(e.target.value)} />
          {REPLY_KINDS.includes(kind) && (
            <label className="small muted row" style={{ gap: 6 }}>
              <input type="checkbox" checked={replied} onChange={(e) => setReplied(e.target.checked)} /> They replied
            </label>
          )}
        </div>
      )}
      <div className="controls">
        <label htmlFor="note-kind" className="sr">Type</label>
        <select id="note-kind" className="select" value={kind} onChange={(e) => setKind(e.target.value as NoteKind)}>
          {KIND_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </optgroup>
          ))}
        </select>
        <label htmlFor="note-reason" className="sr">Reason</label>
        <select id="note-reason" className="select" value={reason} onChange={(e) => setReason(e.target.value as Reason | '')}>
          <option value="">No reason</option>
          {REASON_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.reasons.map((r) => <option key={r} value={r}>{REASON_LABEL[r]}</option>)}
            </optgroup>
          ))}
        </select>
        {reason === 'lead' && linkPicker(leads, leadId, setLeadId, 'lead')}
        {reason === 'search' && linkPicker(jobs, jobId, setJobId, 'job order')}
        {reason === 'mpc' && mpcs.length > 0 && (
          <select className="select" aria-label="Candidate marketed" value={mpcId} onChange={(e) => setMpcId(e.target.value)} style={{ maxWidth: 240 }}>
            <option value="">Which candidate?</option>
            {mpcs.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        )}
        {(reason === 'job_bd' || (reason === 'mpc' && mpcs.length === 0)) && (
          <input className="select" style={{ width: 170 }} aria-label={reason === 'mpc' ? 'Candidate marketed' : 'Role'}
            placeholder={reason === 'mpc' ? 'Candidate' : 'Role'} value={detail} onChange={(e) => setDetail(e.target.value)} />
        )}
        <FollowUpSelect value={fu} picked={picked} onChange={setFu} onPick={setPicked} />
        <button className="btn-link" onClick={() => setMore(!more)}>{more ? 'Less' : 'More'}</button>
        <span style={{ flex: 1 }} />
        <button className="btn" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
      {error && <div className="error">{error}</div>}
    </section>
  );
}
