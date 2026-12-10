import { supabase } from './supabase';
import { tagsOf, type Contact, type Tag } from './types';

export async function contactMap(): Promise<Record<string, Contact>> {
  const { data } = await supabase.from('person_contact').select('*');
  const out: Record<string, Contact> = {};
  (data || []).forEach((r: Contact) => { out[r.person_id] = r; });
  return out;
}

// A person attached to a lead as someone to spec in. No specced_on date means still to do.
export type LeadCand = {
  person_id: string; why: string | null; specced_on: string | null;
  person: { id: string; full_name: string; title: string | null; company: { name: string } | null };
};

export type LeadRow = {
  id: string; role: string; status: 'open' | 'won' | 'closed'; what_we_know: string | null; opened_on: string;
  full_brief: string | null; jd_text: string | null; jd_file_path: string | null; jd_file_name: string | null;
  company: { id: string; name: string } | null; tags: Tag[];
  people: { person_id: string; is_chasing: boolean; person: { id: string; full_name: string; title: string | null; next_follow_up: string | null } }[];
  candidates: LeadCand[];
};

export const LEAD_SELECT = 'id,role,status,what_we_know,opened_on,full_brief,jd_text,jd_file_path,jd_file_name,company:companies(id,name),lead_tags(tag:tags(id,name)),lead_people(person_id,is_chasing,person:people(id,full_name,title,next_follow_up)),lead_candidates(person_id,why,specced_on,person:people(id,full_name,title,company:companies(name)))';

export function toLead(r: any): LeadRow {
  const candidates: LeadCand[] = (r.lead_candidates || []).filter((x: any) => x.person)
    .sort((a: LeadCand, b: LeadCand) => Number(!!a.specced_on) - Number(!!b.specced_on) || a.person.full_name.localeCompare(b.person.full_name));
  return { ...r, company: r.company || null, tags: tagsOf(r.lead_tags), people: (r.lead_people || []).filter((x: any) => x.person), candidates };
}

/** "1 to spec in · 2 specced in", and whether anyone is still waiting to go in. */
export function candSummary(l: LeadRow): { text: string; todo: boolean } {
  const todo = l.candidates.filter((c) => !c.specced_on).length;
  const done = l.candidates.length - todo;
  return { text: [todo ? `${todo} to spec in` : '', done ? `${done} specced in` : ''].filter(Boolean).join(' · '), todo: todo > 0 };
}

export function chasing(l: LeadRow) {
  return (l.people.find((p) => p.is_chasing) || l.people[0])?.person || null;
}

export const STAGES = [
  'identified', 'maybe', 'contacted', 'screening', 'shortlist',
  'submitted', 'interviewing', 'offer', 'placed',
  'declined', 'not_progressed', 'rejected',
] as const;
export type Stage = typeof STAGES[number];
export const STAGE_LABEL: Record<Stage, string> = {
  identified: 'Identified', maybe: 'Maybe', contacted: 'Contacted', screening: 'Screening', shortlist: 'Shortlist',
  submitted: 'Submitted', interviewing: 'Interviewing', offer: 'Offer', placed: 'Placed',
  declined: 'Declined', not_progressed: 'Not progressed', rejected: 'Rejected',
};
// Stages are grouped into four phases for tabs, dropdowns and counts.
export const PHASES: { key: string; label: string; stages: Stage[] }[] = [
  { key: 'sourcing', label: 'Sourcing', stages: ['identified', 'maybe', 'contacted'] },
  { key: 'screening', label: 'Screening', stages: ['screening', 'shortlist'] },
  { key: 'client', label: 'With client', stages: ['submitted', 'interviewing', 'offer', 'placed'] },
  { key: 'closed', label: 'Closed', stages: ['declined', 'not_progressed', 'rejected'] },
];
export const phaseOf = (s: Stage) => PHASES.find((p) => p.stages.includes(s))!.key;
export const JOB_STATUS_LABEL: Record<string, string> = { open: 'Open', on_hold: 'On hold', placed: 'Placed', closed: 'Closed' };
