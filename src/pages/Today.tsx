import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { PERSON_SELECT, toPerson } from '../lib/people';
import { addDays, addWorkingDays, fmtDay, fmtShort, isOverdue, todayISO } from '../lib/dates';
import { KIND_LABEL, REASON_LABEL, WORK_TAGS, type Note, type Person } from '../lib/types';
import Tabs from '../components/Tabs';
import LogBox from '../components/LogBox';

type Row = {
  person: Person;
  tab: string;
  lead: { id: string; role: string } | null;
  last: Note | null;
};

const TABS = ['All', 'Leads', 'Clients', 'Warm', 'Cold', 'Candidates'];
const CAP = 10;

export default function Today() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('All');
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [done, setDone] = useState(0);

  const load = useCallback(async () => {
    const today = todayISO();
    const { data: ppl, error: e1 } = await supabase.from('people').select(PERSON_SELECT)
      .not('next_follow_up', 'is', null).lte('next_follow_up', today).order('next_follow_up');
    if (e1) { setError(e1.message); setLoading(false); return; }
    const people = (ppl || []).map(toPerson);
    const ids = people.map((p) => p.id);
    const [leads, notes, logged] = await Promise.all([
      ids.length ? supabase.from('lead_people').select('person_id,lead:leads(id,role,status)').in('person_id', ids) : Promise.resolve({ data: [] as any[] }),
      ids.length ? supabase.from('notes').select('id,person_id,kind,reason,reason_detail,lead_id,job_order_id,body,occurred_on,created_at').in('person_id', ids).order('occurred_on', { ascending: false }).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as any[] }),
      supabase.from('notes').select('id', { count: 'exact', head: true }).gte('created_at', new Date(new Date().setHours(0, 0, 0, 0)).toISOString()),
    ]);
    const leadBy: Record<string, { id: string; role: string }> = {};
    (leads.data || []).forEach((r: any) => { if (r.lead?.status === 'open' && !leadBy[r.person_id]) leadBy[r.person_id] = r.lead; });
    const lastBy: Record<string, Note> = {};
    (notes.data || []).forEach((n: any) => { if (!lastBy[n.person_id]) lastBy[n.person_id] = n; });
    setRows(people.map((p) => {
      const names = p.tags.map((t) => t.name);
      const tab = leadBy[p.id] ? 'Leads' : names.includes('Client') ? 'Clients' : names.includes('Warm') ? 'Warm'
        : names.includes('Candidate') ? 'Candidates' : 'Cold';
      return { person: p, tab, lead: leadBy[p.id] || null, last: lastBy[p.id] || null };
    }));
    setDone((logged as any).count || 0);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const counts = useMemo(() => TABS.map((t) => ({ key: t, label: t, count: t === 'All' ? rows.length : rows.filter((r) => r.tab === t).length })), [rows]);
  const inTab = rows
    .filter((r) => tab === 'All' || r.tab === tab)
    .sort((a, b) => (a.person.next_follow_up || '').localeCompare(b.person.next_follow_up || ''));
  const shown = more ? inTab : inTab.slice(0, CAP);

  async function snooze(id: string, choice: string) {
    if (!choice) return;
    const next = choice === 'tomorrow' ? addWorkingDays(todayISO(), 1) : addDays(todayISO(), 7);
    const { error } = await supabase.from('people').update({ next_follow_up: next }).eq('id', id);
    if (error) setError(error.message); else load();
  }

  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="wrap">
      <header style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <h1>Today</h1>
        <div className="muted">{today} · {rows.length} to follow up · {done} logged today</div>
      </header>

      <section aria-label="Follow-ups" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Tabs items={counts} value={tab} onChange={(t) => { setTab(t); setOpen(null); setMore(false); }} />
        {error && <div className="error">{error}</div>}
        {loading ? <div className="small muted">Loading…</div> : inTab.length === 0 ? (
          <div className="empty">Nothing due here today.</div>
        ) : (
          <div className="card table">
            <div className="thead">
              <span style={{ flex: '1.3 1 0', minWidth: 0 }}>Person</span>
              <span style={{ flex: '1 1 0', minWidth: 0 }}>Why you are following up</span>
              <span style={{ width: 104 }}>Last action</span>
              <span style={{ width: 92, textAlign: 'right' }}>Due</span>
              <span style={{ width: 168 }} />
            </div>
            {shown.map(({ person: p, lead, last }) => {
              const late = isOverdue(p.next_follow_up);
              const reason = lead ? `Lead · ${lead.role}`
                : last?.reason ? `${REASON_LABEL[last.reason]}${last.reason_detail ? ` · ${last.reason_detail}` : ''}` : '';
              return (
                <div key={p.id} style={{ borderBottom: '1px solid var(--line-soft)' }}>
                  <div className="trow today" style={{ borderBottom: 0 }}>
                    <div style={{ flex: '1.3 1 0', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <Link to={`/people/${p.id}`} style={{ fontWeight: 600 }}>{p.full_name}</Link>
                      {p.company && <span className="small"> · {p.company.name}</span>}
                      {p.title && <span className="small faint"> · {p.title}</span>}
                    </div>
                    <div className="small" style={{ flex: '1 1 0', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {lead ? <Link to={`/leads?open=${lead.id}`} className="strong">{reason}</Link>
                        : last?.reason === 'search' && last.job_order_id ? <Link to={`/job-orders/${last.job_order_id}`} className="strong">{reason}</Link>
                        : <span className="strong">{reason}</span>}
                    </div>
                    <span className="tiny faint" style={{ width: 104, whiteSpace: 'nowrap' }}>
                      {last ? `${KIND_LABEL[last.kind]} ${fmtShort(last.occurred_on)}` : 'Nothing logged'}
                    </span>
                    <span className={'tiny' + (late ? ' warn' : ' muted')} style={{ width: 92, textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {late ? `Overdue · ${fmtDay(p.next_follow_up)}` : 'Due today'}
                    </span>
                    <div className="row acts" style={{ width: 168, gap: 6, justifyContent: 'flex-end' }}>
                      <button className="btn" onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? 'Close' : 'Log'}</button>
                      <select aria-label="Snooze" className="select" value="" onChange={(e) => snooze(p.id, e.target.value)}>
                        <option value="">Snooze</option><option value="tomorrow">Tomorrow</option><option value="week">Next week</option>
                      </select>
                    </div>
                  </div>
                  {open === p.id && (
                    <div style={{ padding: '0 16px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {last && <div className="small muted">Last: {KIND_LABEL[last.kind]} {fmtShort(last.occurred_on)}: {last.body}</div>}
                      <LogBox personId={p.id} lastReason={lead ? 'lead' : last?.reason || null} lastLinkId={lead ? lead.id : last?.lead_id || last?.job_order_id || null}
                        onSaved={() => { setOpen(null); load(); }} />
                    </div>
                  )}
                </div>
              );
            })}
            {!more && inTab.length > CAP && (
              <div className="tfoot"><button className="btn-link" style={{ color: 'var(--link)' }} onClick={() => setMore(true)}>Show {inTab.length - CAP} more</button></div>
            )}
          </div>
        )}
        <div className="tiny faint">Tabs come from tags: {WORK_TAGS.join(', ')}. Anyone with an open lead shows under Leads. Everyone else is Cold.</div>
      </section>
    </div>
  );
}
