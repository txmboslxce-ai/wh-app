import { supabase } from './supabase';
import { tagsOf, type Contact, type Person } from './types';

export const PERSON_SELECT = 'id,full_name,title,company_id,location,email,phone,linkedin,next_follow_up,company:companies(id,name),person_tags(tag:tags(id,name))';

export function toPerson(r: any): Person {
  return { ...r, company: r.company || null, tags: tagsOf(r.person_tags) };
}

export async function loadPeople(): Promise<{ people: Person[]; contact: Record<string, Contact> }> {
  const [p, c] = await Promise.all([
    supabase.from('people').select(PERSON_SELECT).order('full_name'),
    supabase.from('person_contact').select('*'),
  ]);
  if (p.error) throw p.error;
  const contact: Record<string, Contact> = {};
  (c.data || []).forEach((r: Contact) => { contact[r.person_id] = r; });
  return { people: (p.data || []).map(toPerson), contact };
}
