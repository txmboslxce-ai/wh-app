-- Job order: important notes (existing `brief`), full brief, and the job description (file + text).
alter table public.job_orders
  add column full_brief text,
  add column jd_text text,
  add column jd_file_path text,
  add column jd_file_name text;
comment on column public.job_orders.brief is 'Important notes: short, shown at the top of the job order';
comment on column public.job_orders.full_brief is 'Full brief, markdown with fixed sections. Always the current picture; changes are recorded as notes';
comment on column public.job_orders.jd_text is 'Job description text, so it can be read without opening the file';

-- Private file storage for job descriptions; signed-in users only.
insert into storage.buckets (id, name, public) values ('job-files', 'job-files', false) on conflict (id) do nothing;
create policy "job files read" on storage.objects for select to authenticated using (bucket_id = 'job-files');
create policy "job files add" on storage.objects for insert to authenticated with check (bucket_id = 'job-files');
create policy "job files change" on storage.objects for update to authenticated using (bucket_id = 'job-files');
create policy "job files remove" on storage.objects for delete to authenticated using (bucket_id = 'job-files');
