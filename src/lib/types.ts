export type Tag = { id: string; name: string };
export type CompanyRef = { id: string; name: string };

export type Person = {
  id: string;
  full_name: string;
  title: string | null;
  company_id: string | null;
  location: string | null;
  email: string | null;
  phone: string | null;
  linkedin: string | null;
  next_follow_up: string | null;
  company: CompanyRef | null;
  tags: Tag[];
};

export type Company = {
  id: string;
  name: string;
  location: string | null;
  website: string | null;
  linkedin: string | null;
  tags: Tag[];
};

export type NoteKind = 'call' | 'voicemail' | 'email' | 'inmail' | 'connection' | 'li_message' | 'meeting' | 'note';
export type Reason = 'lead' | 'job_bd' | 'mpc' | 'flip' | 'check_in' | 'search';

export type Note = {
  id: string;
  kind: NoteKind;
  reason: Reason | null;
  reason_detail: string | null;
  body: string;
  connected: boolean;
  occurred_on: string;
  pinned: boolean;
  person_id: string | null;
  company_id: string | null;
  lead_id: string | null;
  job_order_id: string | null;
  about_person_id: string | null;
  connected_on?: string | null;
  created_by?: string | null;
  created_at: string;
  person?: { id: string; full_name: string } | null;
  lead?: { id: string; role: string } | null;
};

export type Contact = {
  person_id: string;
  last_reached_out: string | null;
  last_reached_out_kind: NoteKind | null;
  last_connected: string | null;
  last_connected_kind: NoteKind | null;
};

export const KIND_LABEL: Record<NoteKind, string> = {
  call: 'Call', voicemail: 'Voicemail', email: 'Email', inmail: 'InMail',
  connection: 'Connection request', li_message: 'LinkedIn message', meeting: 'Meeting', note: 'Note',
};
// How the type list is grouped when logging.
export const KIND_GROUPS: { label: string; kinds: NoteKind[] }[] = [
  { label: 'LinkedIn', kinds: ['inmail', 'connection', 'li_message'] },
  { label: 'Email', kinds: ['email'] },
  { label: 'Phone', kinds: ['call', 'voicemail'] },
  { label: 'Other', kinds: ['meeting', 'note'] },
];
// Messages that can be marked as replied to after the fact.
export const REPLY_KINDS: NoteKind[] = ['email', 'inmail', 'connection', 'li_message'];

export const REASON_LABEL: Record<Reason, string> = {
  lead: 'Lead', job_bd: 'Job BD', mpc: 'MPC', flip: 'Flip', check_in: 'Check-in', search: 'Search',
};
// How the reason list is grouped when logging.
export const REASON_GROUPS: { label: string; reasons: Reason[] }[] = [
  { label: 'BD', reasons: ['lead', 'job_bd', 'mpc', 'flip'] },
  { label: 'Recruitment', reasons: ['search'] },
  { label: 'General', reasons: ['check_in'] },
];

// The tags that sort people into tabs on Today and People. Everyone else is cold.
export const WORK_TAGS = ['Client', 'Warm', 'Candidate'];

export function tagsOf(rows: { tag: Tag | null }[] | null | undefined): Tag[] {
  return (rows || []).map((r) => r.tag).filter((t): t is Tag => !!t).sort((a, b) => a.name.localeCompare(b.name));
}
