import { supabase } from './supabase';
import { tagsOf, type Contact, type Tag } from './types';

export async function contactMap(): Promise<Record<string, Contact>> {
  const { data } = await supabase.from('person_contact').select('*');
  const out: Record<string, Contact> = {};
  (data || []).forEach((r: Contact) => { out[r.person_id] = r; });
  return out;
}

export type LeadRow = {
  id: string; role: string; status: 'open' | 'won' | 'closed'; what_we_know: string | null; opened_on: string;
  company: { id: string; name: string } | null; tags: Tag[];
  people: { person_id: string; is_chasing: boolean; person: { id: string; full_name: string; title: string | null; next_follow_up: string | null } }[];
};

export const LEAD_SELECT = 'id,role,status,what_we_know,opened_on,company:companies(id,name),lead_tags(tag:tags(id,name)),lead_people(person_id,is_chasing,person:people(id,full_name,title,next_follow_up))';

export function toLead(r: any): LeadRow {
  return { ...r, company: r.company || null, tags: tagsOf(r.lead_tags), people: (r.lead_people || []).filter((x: any) => x.person) };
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
