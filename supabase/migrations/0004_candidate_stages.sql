-- Candidate stages in four phases: sourcing, screening, with client, closed.
alter table public.job_order_candidates drop constraint job_order_candidates_stage_check;
update public.job_order_candidates set stage = 'contacted' where stage = 'longlist';
alter table public.job_order_candidates alter column stage set default 'identified';
alter table public.job_order_candidates add constraint job_order_candidates_stage_check check (stage in (
  'identified', 'maybe', 'contacted', 'screening', 'shortlist',
  'submitted', 'interviewing', 'offer', 'placed',
  'declined', 'not_progressed', 'rejected'));
