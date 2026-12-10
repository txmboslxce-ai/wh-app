import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fetchAll } from '../lib/fetchAll';
import { addDays, fmtDay, todayISO } from '../lib/dates';
import { PHASES } from '../lib/data';
import {
  buildReport, dayLabel, monthBefore, monthStart, parse, pct, plural, quarterStart, weekStart,
  type PeriodKey, type RData, type RJob, type RLead, type RNote, type RPerson, type RUser,
} from '../lib/report';
import Tabs from '../components/Tabs';

// Chart colours for the two kinds of outreach. Checked to stay apart for colour-blind readers.
const BD = '#3562A8';
const REC = '#C77F3A';
const CHART_H = 150;

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: 'today', label: 'Today' }, { key: 'week', label: 'This week' }, { key: 'month', label: 'This month' }, { key: 'quarter', label: 'This quarter' },
];
const firstName = (email: string) => { const n = email.split('@')[0].split(/[._]/)[0]; return n.charAt(0).toUpperCase() + n.slice(1); };

export default function Reports() {
  const today = todayISO();
  const [key, setKey] = useState<PeriodKey>('week');
  const [who, setWho] = useState('');
  const [data, setData] = useState<RData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        // Far enough back for the quarter, last month's comparison and the 30-day rates.
        const earliest = [quarterStart(today), monthStart(monthBefore(today)), addDays(today, -30), addDays(weekStart(today), -7)].sort()[0];
        const [notes, people, leads, jobs, overdue, users] = await Promise.all([
          fetchAll<RNote>(() => supabase.from('notes').select('kind,reason,connected,connected_on,occurred_on,job_order_id,created_by')
            .or(`occurred_on.gte.${earliest},connected_on.gte.${earliest}`).order('id')),
          fetchAll<RPerson>(() => supabase.from('people').select('id,created_at,created_by,person_tags(tag:tags(name))').gte('created_at', parse(earliest).toISOString()).order('id')),
          fetchAll<RLead>(() => supabase.from('leads').select('id,role,status,opened_on,status_changed_on,created_by,company:companies(name),lead_people(is_chasing,person:people(id,full_name))').order('id')),
          supabase.from('job_orders').select('id,role,company:companies(name),job_order_candidates(stage)').in('status', ['open', 'on_hold']).order('opened_on', { ascending: false }),
          supabase.from('people').select('id', { count: 'exact', head: true }).lt('next_follow_up', today),
          supabase.rpc('app_users'),
        ]);
        if (jobs.error) throw jobs.error;
        if (live) setData({ notes, people, leads, jobs: (jobs.data || []) as any[] as RJob[], overdue: overdue.count || 0, users: (users.data || []) as RUser[] });
      } catch (e) { if (live) setError((e as Error).message); }
    })();
    return () => { live = false; };
  }, [today]);

  const r = useMemo(() => (data ? buildReport(data, key, who, today) : null), [data, key, who, today]);

  if (error) return <div className="wrap"><h1>Reports</h1><div className="error">{error}</div></div>;
  if (!data || !r) return <div className="wrap"><h1>Reports</h1><div className="small muted">Loading…</div></div>;
  const px = CHART_H / r.top;

  return (
    <div className="wrap">
      <header style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <h1>Reports</h1>
        <div className="muted">{r.p.label}{data.overdue > 0 && <> · <Link to="/" className="warn" style={{ fontWeight: 500 }}>{plural(data.overdue, 'follow-up')} overdue</Link></>}</div>
      </header>

      <section aria-label="Activity" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Tabs value={key} onChange={(k) => setKey(k as PeriodKey)} items={PERIODS} right={
          <select aria-label="Whose activity" className="select bare" value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Everyone</option>{data.users.map((u) => <option key={u.id} value={u.id}>{firstName(u.email)}</option>)}
          </select>} />
        <div className="tiles">
          <Tile label="BD outreach" n={r.bd.n} sub={r.bd.sub} />
          <Tile label="Recruitment outreach" n={r.rec.n} sub={r.rec.sub} />
          <Tile label="Connects" n={r.con.n} sub={r.con.sub} />
          <Tile label="People added" n={r.ppl.n} sub={r.ppl.sub} />
          <Tile label="New leads" n={r.newLeads.n} sub={r.newLeads.sub} />
          <Tile label="Open leads" n={r.open} sub="Right now" />
        </div>
      </section>

      <section aria-label="Daily outreach" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="between" style={{ alignItems: 'baseline' }}>
          <h2>Daily outreach <span className="count">last 10 working days</span></h2>
          <div className="row tiny" style={{ gap: 16, color: 'var(--ink-2)' }}>
            <span><span className="sw" style={{ background: BD }} />BD</span>
            <span><span className="sw" style={{ background: REC }} />Recruitment</span>
          </div>
        </div>
        <div className="card" style={{ padding: '18px 16px 8px', overflowX: 'auto' }}>
          <div style={{ minWidth: 640 }}>
            <div role="img" aria-label="Stacked columns of BD and recruitment outreach per day. The table below holds the same numbers."
              style={{ marginLeft: '12%', position: 'relative', height: CHART_H, borderBottom: '1px solid var(--input)' }}>
              {[1, 2, 3].map((i) => {
                const v = (r.top / 3) * i;
                return (
                  <Fragment key={i}>
                    <div style={{ position: 'absolute', left: 0, right: 0, bottom: v * px, height: 1, background: '#EEF1F5' }} />
                    <div className="faint" style={{ position: 'absolute', left: -34, width: 26, bottom: v * px - 7, fontSize: 11, textAlign: 'right', lineHeight: '14px' }}>{v}</div>
                  </Fragment>
                );
              })}
              <div style={{ position: 'relative', display: 'flex', height: CHART_H }}>
                {r.days.map((x) => (
                  <div key={x.d} title={`${fmtDay(x.d)}: ${x.bd} BD, ${x.rec} recruitment, ${plural(x.con, 'connect')}`}
                    style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}>
                    {x.rec > 0 && <div style={{ width: 24, height: Math.max(x.rec * px - (x.bd > 0 ? 2 : 0), 2), background: REC, borderRadius: '4px 4px 0 0' }} />}
                    {x.bd > 0 && <div style={{ width: 24, height: Math.max(x.bd * px, 2), background: BD, borderRadius: x.rec > 0 ? 0 : '4px 4px 0 0' }} />}
                  </div>
                ))}
              </div>
            </div>
            <table className="rep days">
              <thead><tr><th scope="col" style={{ width: '12%' }}><span className="sr">Day</span></th>
                {r.days.map((x) => <th key={x.d} scope="col" className={x.d === today ? 'strong' : undefined}>{dayLabel(x.d)}</th>)}</tr></thead>
              <tbody>
                <tr><th scope="row"><span className="sw" style={{ background: BD }} />BD</th>{r.days.map((x) => <td key={x.d} className={x.d === today ? 'strong' : undefined}>{x.bd}</td>)}</tr>
                <tr><th scope="row"><span className="sw" style={{ background: REC }} />Recruitment</th>{r.days.map((x) => <td key={x.d} className={x.d === today ? 'strong' : undefined}>{x.rec}</td>)}</tr>
                <tr><th scope="row">Connects</th>{r.days.map((x) => <td key={x.d} className={x.d === today ? 'strong' : undefined}>{x.con}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section aria-label="What is working" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>What's working <span className="count">connect rate, last 30 days</span></h2>
        {r.all.sent === 0 ? <div className="empty">No outreach logged in the last 30 days.</div> : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
            <RateTable head="By reason" rows={r.byReason} all={r.all} />
            <RateTable head="By channel" rows={r.byChannel} all={r.all} />
          </div>
        )}
      </section>

      <section aria-label="Searches" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Searches <span className="count">{r.searches.length} open</span></h2>
        {r.searches.length === 0 ? <div className="empty">No open job orders.</div> : (
          <div className="card" style={{ overflowX: 'auto' }}>
            <table className="rep" style={{ minWidth: 620 }}>
              <thead><tr><th scope="col" style={{ width: '40%' }}>Job order</th>{PHASES.slice(0, 3).map((ph) => <th key={ph.key} scope="col">{ph.label}</th>)}
                <th scope="col">Outreach this week</th><th scope="col">Replies this week</th></tr></thead>
              <tbody>
                {r.searches.map((s) => (
                  <tr key={s.id}>
                    <th scope="row" style={{ fontWeight: 400 }}><Link to={`/job-orders/${s.id}`} style={{ fontWeight: 600 }}>{s.role}</Link>{s.company && <span className="muted"> · {s.company}</span>}</th>
                    {s.phases.map((n, i) => <td key={i}>{n}</td>)}
                    <td>{s.out === 0 ? <span className="warn">None</span> : s.out}</td>
                    <td>{s.replies}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-label="Leads" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2>Leads</h2>
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 32px', padding: '12px 16px' }}>
            <Stat n={r.open} label="open now" /><Stat n={r.newLeads.n} label={`new ${r.p.inPeriod}`} />
            <Stat n={r.won} label="won this month" /><Stat n={r.closed} label="closed this month" />
          </div>
          {r.latest.length > 0 && <div className="tiny faint" style={{ padding: '6px 16px', borderTop: '1px solid var(--line-soft)' }}>Most recent</div>}
          {r.latest.map((l) => {
            const chase = (l.lead_people.find((x) => x.is_chasing) || l.lead_people[0])?.person;
            return (
              <div key={l.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 12px', padding: '9px 16px', borderTop: '1px solid var(--line-soft)' }}>
                <div style={{ flex: '1 1 260px', minWidth: 0 }}><Link to={`/leads?open=${l.id}`} style={{ fontWeight: 600 }}>{l.role}</Link>{l.company && <span className="small muted"> · {l.company.name}</span>}</div>
                {chase && <span className="small" style={{ color: 'var(--ink-2)' }}>Chasing <Link to={`/people/${chase.id}`}>{chase.full_name}</Link></span>}
                <span className="tiny faint" style={{ width: 130, textAlign: 'right' }}>Opened {fmtDay(l.opened_on)}</span>
              </div>
            );
          })}
        </div>
      </section>
      <div className="tiny faint">Outreach is calls, voicemails, emails, InMails, connection requests and LinkedIn messages. Reason Search counts as recruitment; everything else is BD. A connect is a call, a meeting or a reply, counted on the day it happened.</div>
    </div>
  );
}

function Tile({ label, n, sub }: { label: string; n: number; sub: string }) {
  return <div className="tile"><div className="tiny muted">{label}</div><div className="num">{n}</div><div className="tiny faint">{sub}</div></div>;
}

function Stat({ n, label }: { n: number; label: string }) {
  return <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}><span className="num sm">{n}</span><span className="small muted">{label}</span></div>;
}

type Rate = { label: string; sent: number; connected: number };
function RateTable({ head, rows, all }: { head: string; rows: Rate[]; all: Rate }) {
  return (
    <div className="card" style={{ flex: '1 1 320px', minWidth: 0, overflow: 'hidden' }}>
      <table className="rep">
        <thead><tr><th scope="col" style={{ width: '40%' }}>{head}</th><th scope="col">Sent</th><th scope="col">Connected</th><th scope="col">Rate</th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.label}><th scope="row">{x.label}</th><td>{x.sent}</td><td>{x.connected}</td><td className="strong">{pct(x.connected, x.sent)}</td></tr>)}</tbody>
        <tfoot><tr><th scope="row">{all.label}</th><td>{all.sent}</td><td>{all.connected}</td><td>{pct(all.connected, all.sent)}</td></tr></tfoot>
      </table>
    </div>
  );
}
