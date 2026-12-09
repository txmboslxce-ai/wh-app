import { supabase } from './supabase';
import type { Tag } from './types';

export type TagTarget = { table: 'person_tags' | 'company_tags' | 'lead_tags' | 'job_order_tags'; column: string; id: string };

export async function allTags(): Promise<Tag[]> {
  const { data } = await supabase.from('tags').select('id,name').order('name');
  return data || [];
}

export async function findOrCreateTag(name: string): Promise<Tag> {
  const clean = name.trim();
  const { data: found } = await supabase.from('tags').select('id,name').ilike('name', clean).maybeSingle();
  if (found) return found;
  const { data, error } = await supabase.from('tags').insert({ name: clean }).select('id,name').single();
  if (error) throw error;
  return data;
}

export async function addTag(target: TagTarget, name: string): Promise<Tag> {
  const tag = await findOrCreateTag(name);
  const { error } = await supabase.from(target.table).upsert({ [target.column]: target.id, tag_id: tag.id });
  if (error) throw error;
  return tag;
}

export async function removeTag(target: TagTarget, tagId: string) {
  const { error } = await supabase.from(target.table).delete().eq(target.column, target.id).eq('tag_id', tagId);
  if (error) throw error;
}
