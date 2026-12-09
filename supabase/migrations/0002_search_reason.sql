-- Recruitment gets a reason of its own: a note can be about a search (job order).
alter table public.notes drop constraint notes_reason_check;
alter table public.notes add constraint notes_reason_check
  check (reason in ('lead', 'job_bd', 'mpc', 'flip', 'check_in', 'search'));
