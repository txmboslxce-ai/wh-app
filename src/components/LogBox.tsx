import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { todayISO, addDays } from '../lib/dates';
import { KIND_LABEL, REASON_LABEL, type NoteKind, type Reason } from '../lib/types';
import FollowUpSelect, { resolveFollowUp, type FollowUpChoice } from './FollowUpSelect';

/** Log a touch on a person, and set (or clear) their next follow-up in the same step. */
export default function LogBox({ personId, leads, lastReason, onSaved }: {
  personId: string;
  leads: { id: string; role: string }[];
  lastReason?: Reason | null;
  onSaved: () => void;
}) {
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<NoteKind>('call');
  const [reason, setReason] = useState<Reason | ''>(lastReason || '');
  const [detail, setDetail] = useState('');
  const [fu, setFu] = useState<FollowUpChoice>('none');
  const [picked, setPicked] = useState('');
  const [more, setMore] = useState(false);
  const [when, setWhen] = useState(todayISO());
  const [leadId, setLeadId] = useState('');
  const [replied, setReplied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!body.trim()) { setError('Write a note first.'); return; }
    if (fu === 'pick' && !picked) { setError('Pick a follow-up date, or choose No follow-up.'); return; }
    setSaving(true); setError('');
    const { error: e1 } = await supabase.from('notes').insert({
      person_id: personId, kind, body: body.trim(), occurred_on: when,
      reason: reason || null, reason_detail: detail.trim() || null,
      lead_id: leadId || null, connected: replied,
    });
    if (e1) { setSaving(false); setError(e1.message); return; }
    const { error: e2 } = await supabase.from('people').update({ next_follow_up: resolveFollowUp(fu, picked) }).eq('id', personId);
    setSaving(false);
    if (e2) { setError(e2.message); return; }
    setBody(''); setDetail(''); setFu('none'); setPicked(''); setMore(false); setWhen(todayISO()); setLeadId(''); setReplied(false);
    onSaved();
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
          {leads.length > 0 && <>
            <label className="tiny muted" htmlFor="note-lead">About</label>
            <select id="note-lead" className="select" value={leadId} onChange={(e) => setLeadId(e.target.value)} style={{ maxWidth: 260 }}>
              <option value="">No lead</option>
              {leads.map((l) => <option key={l.id} value={l.id}>{l.role}</option>)}
            </select>
          </>}
          {(kind === 'email' || kind === 'inmail') && (
            <label className="small muted row" style={{ gap: 6 }}>
              <input type="checkbox" checked={replied} onChange={(e) => setReplied(e.target.checked)} /> They replied
            </label>
          )}
        </div>
      )}
      <div className="controls">
        <label htmlFor="note-kind" className="sr">Type</label>
        <select id="note-kind" className="select" value={kind} onChange={(e) => setKind(e.target.value as NoteKind)}>
          {(Object.keys(KIND_LABEL) as NoteKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <label htmlFor="note-reason" className="sr">Reason</label>
        <select id="note-reason" className="select" value={reason} onChange={(e) => setReason(e.target.value as Reason | '')}>
          <option value="">No reason</option>
          {(Object.keys(REASON_LABEL) as Reason[]).map((r) => <option key={r} value={r}>{REASON_LABEL[r]}</option>)}
        </select>
        {(reason === 'job_bd' || reason === 'mpc') && (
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
