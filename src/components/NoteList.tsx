import { useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';
import Chev from './Chev';
import Tabs from './Tabs';
import { fmtMonth, fmtShort } from '../lib/dates';
import { KIND_LABEL, REASON_LABEL, REPLY_KINDS, type Note, type NoteKind } from '../lib/types';

const FILTERS: [string, NoteKind | null][] = [
  ['All', null], ['Calls', 'call'], ['Voicemails', 'voicemail'], ['Emails', 'email'], ['InMails', 'inmail'], ['Connection requests', 'connection'], ['LinkedIn messages', 'li_message'], ['Meetings', 'meeting'], ['Notes', 'note'],
];

/** BEACON-style notes: type filter, collapsible months, collapsible notes. */
export default function NoteList({ notes, showWho, onChanged }: { notes: Note[]; showWho?: boolean; onChanged?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);

  // Mark an email or InMail as replied to (or undo), so it counts as connected.
  async function toggleReplied(n: Note) {
    setBusy(n.id);
    const { error } = await supabase.from('notes').update({ connected: !n.connected }).eq('id', n.id);
    setBusy(null);
    if (error) alert(error.message); else onChanged?.();
  }

  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [shutMonths, setShutMonths] = useState<Record<string, boolean>>({});
  const [shutNotes, setShutNotes] = useState<Record<string, boolean>>({});

  const tabs = FILTERS.map(([label, kind]) => ({
    key: label, label, count: kind ? notes.filter((n) => n.kind === kind).length : notes.length,
  })).filter((t) => t.key === 'All' || (t.count ?? 0) > 0);

  const months = useMemo(() => {
    const kind = FILTERS.find((f) => f[0] === filter)?.[1];
    const needle = q.trim().toLowerCase();
    const shown = notes.filter((n) => (!kind || n.kind === kind) && (!needle || n.body.toLowerCase().includes(needle)));
    const out: { label: string; notes: Note[] }[] = [];
    for (const n of shown) {
      const label = fmtMonth(n.occurred_on);
      let m = out.find((x) => x.label === label);
      if (!m) { m = { label, notes: [] }; out.push(m); }
      m.notes.push(n);
    }
    return out;
  }, [notes, filter, q]);

  return (
    <section aria-label="Notes" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Tabs items={tabs} value={filter} onChange={setFilter} right={
        searching
          ? <input autoFocus className="select" placeholder="Search notes" aria-label="Search notes" value={q}
              onChange={(e) => setQ(e.target.value)} onBlur={() => { if (!q) setSearching(false); }} />
          : <button className="btn-link" aria-label="Search notes" onClick={() => setSearching(true)}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg>
            </button>
      } />
      {months.length === 0 && <div className="empty">{notes.length ? 'No notes match.' : 'No notes yet.'}</div>}
      {months.map((m) => {
        const shut = !!shutMonths[m.label];
        return (
          <div key={m.label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button className="month" onClick={() => setShutMonths({ ...shutMonths, [m.label]: !shut })}>
              <Chev shut={shut} size={12} /> {m.label} <span style={{ fontWeight: 400 }}>· {m.notes.length}</span>
            </button>
            {!shut && m.notes.map((n) => {
              const closed = !!shutNotes[n.id];
              return (
                <article key={n.id} className="note">
                  <div className="meta">
                    <span className="kind">{KIND_LABEL[n.kind]}</span>
                    <span>· {fmtShort(n.occurred_on)}</span>
                    {showWho && (n.person
                      ? <span>· <Link to={`/people/${n.person.id}`}>{n.person.full_name}</Link></span>
                      : <span>· Company</span>)}
                    {n.reason === 'lead' && n.lead_id
                      ? <span>· Lead: <Link to={`/leads?open=${n.lead_id}`}>{n.lead?.role || n.reason_detail || 'open'}</Link></span>
                      : n.reason === 'search' && n.job_order_id
                        ? <span>· Search: <Link to={`/job-orders/${n.job_order_id}`}>{n.reason_detail || 'open'}</Link></span>
                        : n.reason === 'mpc' && n.about_person_id
                          ? <span>· MPC: <Link to={`/mpcs?open=${n.about_person_id}`}>{n.reason_detail || 'candidate'}</Link></span>
                          : n.reason && <span>· {REASON_LABEL[n.reason]}{n.reason_detail ? `: ${n.reason_detail}` : ''}</span>}
                    {n.lead && n.reason !== 'lead' && <span>· re: <Link to={`/leads?open=${n.lead.id}`}>{n.lead.role}</Link></span>}
                    {n.pinned && <span>· Pinned</span>}
                    {REPLY_KINDS.includes(n.kind) && onChanged && (
                      <button className={'btn-link tiny' + (n.connected ? ' strong' : '')} disabled={busy === n.id}
                        title={n.connected ? 'Click to undo' : 'They replied: counts as connected'}
                        onClick={() => toggleReplied(n)}>· {n.connected ? 'Replied ✓' : 'Mark replied'}</button>
                    )}
                    {REPLY_KINDS.includes(n.kind) && !onChanged && n.connected && <span>· Replied</span>}
                    <span style={{ flex: 1 }} />
                    <button className="btn-link" aria-label={closed ? 'Expand note' : 'Collapse note'}
                      onClick={() => setShutNotes({ ...shutNotes, [n.id]: !closed })}><Chev shut={closed} /></button>
                  </div>
                  <div className={'body' + (closed ? ' clamp' : '')}>{n.body}</div>
                </article>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}
