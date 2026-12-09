import { supabase } from './supabase';

/** Match a company by name (ignoring case) or create it. Empty name means no company. */
export async function companyIdFor(name: string): Promise<string | null> {
  const clean = name.trim();
  if (!clean) return null;
  const { data: found } = await supabase.from('companies').select('id').ilike('name', clean).limit(1).maybeSingle();
  if (found) return found.id;
  const { data, error } = await supabase.from('companies').insert({ name: clean }).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function companyNames(): Promise<string[]> {
  const { data } = await supabase.from('companies').select('name').order('name');
  return (data || []).map((c) => c.name);
}
