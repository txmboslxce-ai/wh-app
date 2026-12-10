import { addDays, todayISO, toISO } from './dates';
import { PHASES, phaseOf, type Stage } from './data';
import { REASON_LABEL, REPLY_KINDS, type NoteKind, type Reason } from './types';

// The slice of a note the Reports page needs.
export type RNote = {
  kind: NoteKind; reason: Reason | null; connected: boolean; connected_on: string | null;
  occurred_on: string; job_order_id: string | null; created_by: string | null;
};

/** Reaching out: calls, voicemails, emails and InMails. Meetings and plain notes are not outreach. */
export const OUTREACH: NoteKind[] = ['call', 'voicemail', 'email', 'inmail', 'connection', 'li_message'];
export const isOutreach = (n: RNote) => OUTREACH.includes(n.kind);
/** Recruitment is outreach for a search. Everything else is BD. */
export const isRecruitment = (n: RNote) => n.reason === 'search';

export const parse = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const part = (iso: string, o: Intl.DateTimeFormatOptions) => parse(iso).toLocaleDateString('en-GB', o);
/** "Thu 10" */
export const dayLabel = (iso: string) => `${part(iso, { weekday: 'short' })} ${parse(iso).getDate()}`;
/** "10 December" */
export const dayMonth = (iso: string) => `${parse(iso).getDate()} ${part(iso, { month: 'long' })}`;
/** "Thursday 10 December" */
const fullDay = (iso: string) => `${part(iso, { weekday: 'long' })} ${dayMonth(iso)}`;

export const weekStart = (iso: string) => addDays(iso, -((parse(iso).getDay() + 6) % 7));
export const monthStart = (iso: string) => iso.slice(0, 8) + '01';
export function quarterStart(iso: string): string {
  const d = parse(iso);
  return toISO(new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1));
}
/** The same day of the month, one month earlier (the last day if that month is shorter). */
export function monthBefore(iso: string): string {
  const d = parse(iso);
  const last = new Date(d.getFullYear(), d.getMonth(), 0).getDate();
  return toISO(new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), last)));
}

export type PeriodKey = 'today' | 'week' | 'month' | 'quarter';
export type Period = {
  key: PeriodKey; from: string; to: string;
  label: string;        // "Mon 7 to Thu 10 December"
  inPeriod: string;     // "this week"
  prev: { from: string; to: string; label: string } | null; // the same stretch of the period before
};

export function period(key: PeriodKey, today = todayISO()): Period {
  if (key === 'today') return { key, from: today, to: today, label: fullDay(today), inPeriod: 'today', prev: null };
  if (key === 'week') {
    const from = weekStart(today);
    const sameMonth = from.slice(0, 7) === today.slice(0, 7);
    const start = sameMonth ? dayLabel(from) : `${part(from, { weekday: 'short' })} ${dayMonth(from)}`;
    const label = from === today ? fullDay(today) : `${start} to ${part(today, { weekday: 'short' })} ${dayMonth(today)}`;
    return { key, from, to: today, label, inPeriod: 'this week', prev: { from: addDays(from, -7), to: addDays(today, -7), label: 'this time last week' } };
  }
  if (key === 'month') {
    const from = monthStart(today);
    const pto = monthBefore(today);
    return { key, from, to: today, label: from === today ? dayMonth(today) : `1 to ${dayMonth(today)}`, inPeriod: 'this month', prev: { from: monthStart(pto), to: pto, label: 'this time last month' } };
  }
  const from = quarterStart(today);
  return { key, from, to: today, label: `${dayMonth(from)} to ${dayMonth(today)}`, inPeriod: 'this quarter', prev: null };
}

export const within = (iso: string | null | undefined, from: string, to: string) => !!iso && iso >= from && iso <= to;

/** The last `n` working days, oldest first, ending today (or last Friday at a weekend). */
export function workingDays(n: number, today = todayISO()): string[] {
  const out: string[] = [];
  for (let d = today; out.length < n; d = addDays(d, -1)) {
    const wd = parse(d).getDay();
    if (wd !== 0 && wd !== 6) out.unshift(d);
  }
  return out;
}

/** A round axis top for a chart with three gridlines. */
export function axisTop(max: number): number {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
  const step = steps.find((s) => s * 3 >= max) || Math.ceil(max / 3);
  return step * 3;
}

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const pct = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : '–');

// ---- The numbers on the Reports page -------------------------------------------

export type RPerson = { id: string; created_at: string; created_by: string | null; person_tags: { tag: { name: string } | null }[] };
export type RLead = {
  id: string; role: string; status: string; opened_on: string; status_changed_on: string | null; created_by: string | null;
  company: { name: string } | null; lead_people: { is_chasing: boolean; person: { id: string; full_name: string } | null }[];
};
export type RJob = { id: string; role: string; company: { name: string } | null; job_order_candidates: { stage: Stage }[] };
export type RUser = { id: string; email: string };
export type RData = { notes: RNote[]; people: RPerson[]; leads: RLead[]; jobs: RJob[]; overdue: number; users: RUser[] };


const REASON_ORDER: (Reason | 'none')[] = ['flip', 'mpc', 'job_bd', 'lead', 'check_in', 'search', 'none'];
const joined = (parts: string[], none: string) => parts.filter(Boolean).join(' · ') || none;

function channels(list: RNote[]): string {
  const n = (k: string[]) => list.filter((x) => k.includes(x.kind)).length;
  const [inmail, conn, msg, email, calls] = [n(['inmail']), n(['connection']), n(['li_message']), n(['email']), n(['call', 'voicemail'])];
  return joined([inmail ? `${inmail} InMail` : '', conn ? plural(conn, 'connection request') : '', msg ? plural(msg, 'LinkedIn message') : '',
    email ? `${email} email` : '', calls ? plural(calls, 'call') : ''], '');
}

/** Everything the Reports page shows, worked out from the rows. `who` is a user id, or '' for everyone. */
export function buildReport(data: RData, key: PeriodKey, who: string, today: string) {
  const p = period(key, today);
  const mine = <T extends { created_by: string | null }>(list: T[]) => (who ? list.filter((x) => x.created_by === who) : list);
  const notes = mine(data.notes);
  const leads = mine(data.leads);
  const people = mine(data.people).map((x) => ({ day: toISO(new Date(x.created_at)), candidate: x.person_tags.some((t) => t.tag?.name === 'Candidate') }));
  const outreach = notes.filter(isOutreach);
  const none = key === 'today' ? 'None today' : 'None yet';
  const since = `Since ${dayMonth(p.from)}`;

  // One outreach tile: the count, and underneath either the channels (today), last period's count, or the start date.
  const tile = (rec: boolean) => {
    const of = (from: string, to: string) => outreach.filter((n) => isRecruitment(n) === rec && within(n.occurred_on, from, to));
    const now = of(p.from, p.to);
    const sub = key === 'today' ? channels(now) || none : p.prev ? `${of(p.prev.from, p.prev.to).length} ${p.prev.label}` : since;
    return { n: now.length, sub };
  };
  const connects = notes.filter((n) => n.connected && within(n.connected_on, p.from, p.to));
  const count = (k: string[]) => connects.filter((n) => k.includes(n.kind)).length;
  const added = people.filter((x) => within(x.day, p.from, p.to));
  const cands = added.filter((x) => x.candidate).length;
  const newLeads = leads.filter((l) => within(l.opened_on, p.from, p.to));
  const open = leads.filter((l) => l.status === 'open');

  // Daily chart: the last ten working days.
  const days = workingDays(10, today).map((d) => {
    const o = outreach.filter((n) => n.occurred_on === d);
    const rec = o.filter(isRecruitment).length;
    return { d, bd: o.length - rec, rec, con: notes.filter((n) => n.connected && n.connected_on === d).length };
  });
  const top = axisTop(Math.max(1, ...days.map((x) => x.bd + x.rec)));

  // What's working: of the outreach sent in the last 30 days, how much connected.
  const recent = outreach.filter((n) => n.occurred_on >= addDays(today, -29));
  const rate = (label: string, list: RNote[]) => ({ label, sent: list.length, connected: list.filter((n) => n.connected).length });
  const byReason = REASON_ORDER.map((k) => rate(k === 'none' ? 'No reason' : REASON_LABEL[k], recent.filter((n) => (n.reason || 'none') === k))).filter((x) => x.sent);
  const byChannel = [rate('InMail', recent.filter((n) => n.kind === 'inmail')), rate('Connection request', recent.filter((n) => n.kind === 'connection')),
    rate('LinkedIn message', recent.filter((n) => n.kind === 'li_message')), rate('Email', recent.filter((n) => n.kind === 'email')),
    rate('Phone', recent.filter((n) => n.kind === 'call' || n.kind === 'voicemail'))].filter((x) => x.sent);

  // Searches: where the candidates sit, and whether anything went out this week.
  const wk = weekStart(today);
  const searches = data.jobs.map((j) => ({
    id: j.id, role: j.role, company: j.company?.name || '',
    phases: PHASES.slice(0, 3).map((ph) => j.job_order_candidates.filter((c) => phaseOf(c.stage) === ph.key).length),
    out: outreach.filter((n) => n.job_order_id === j.id && n.occurred_on >= wk).length,
    replies: notes.filter((n) => n.job_order_id === j.id && n.connected && !!n.connected_on && n.connected_on >= wk).length,
  }));

  const ms = monthStart(today);
  return {
    p, days, top, byReason, byChannel, all: rate('All', recent), searches,
    bd: tile(false), rec: tile(true),
    con: { n: connects.length, sub: joined([count(['call']) ? plural(count(['call']), 'call') : '', count(['meeting']) ? plural(count(['meeting']), 'meeting') : '',
      count(REPLY_KINDS) ? plural(count(REPLY_KINDS), 'reply', 'replies') : ''], none) },
    ppl: { n: added.length, sub: joined([cands ? plural(cands, 'candidate') : '', added.length - cands ? plural(added.length - cands, 'contact') : ''], none) },
    newLeads: { n: newLeads.length, sub: p.prev ? `${leads.filter((l) => within(l.opened_on, p.prev!.from, p.prev!.to)).length} ${p.prev.label}` : key === 'today' ? (newLeads.length ? 'Opened today' : none) : since },
    open: open.length,
    won: leads.filter((l) => l.status === 'won' && within(l.status_changed_on, ms, today)).length,
    closed: leads.filter((l) => l.status === 'closed' && within(l.status_changed_on, ms, today)).length,
    latest: [...open].sort((a, b) => b.opened_on.localeCompare(a.opened_on)).slice(0, 3),
  };
}
