-- Leads become the source of knowledge before a job order exists; MPC campaigns; and the
-- dates and authorship the Reports page needs.

-- Leads: brief and job description (same fields as a job order), when the status changed, who added it.
alter table public.leads
  add column full_brief text,
  add column jd_text text,
  add column jd_file_path text,
  add column jd_file_name text,
  add column status_changed_on date,
  add column created_by uuid references auth.users(id) default auth.uid();
comment on column public.leads.full_brief is 'Brief, markdown with the same headings as a job order brief. Copied to the job order when the lead is won';
comment on column public.leads.jd_text is 'Job description text. Copied to the job order when the lead is won';

-- Potential candidates on a lead: people to spec in, and when they were.
create table public.lead_candidates (
  lead_id uuid not null references public.leads(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  why text,
  specced_on date,              -- empty means still to spec in
  added_at timestamptz not null default now(),
  primary key (lead_id, person_id)
);
create index lead_candidates_person_idx on public.lead_candidates (person_id);
alter table public.lead_candidates enable row level security;
create policy "signed in" on public.lead_candidates for all to authenticated using (true) with check (true);

-- MPCs: a person tagged MPC, with a pitch. Who they were marketed to comes from notes
-- with reason 'mpc' and about_person_id set to the candidate.
alter table public.people
  add column mpc_pitch text,
  add column created_by uuid references auth.users(id) default auth.uid();
create index notes_about_person_idx on public.notes (about_person_id) where about_person_id is not null;

-- Reports: the day a connect happened (a reply can come days after the message was sent).
alter table public.notes add column connected_on date;
update public.notes set connected_on = occurred_on where connected;

create or replace function public.notes_default_connected() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.kind in ('call', 'meeting') and new.connected = false then
      new.connected = true;
    end if;
    if new.connected and new.connected_on is null then
      new.connected_on = new.occurred_on;
    end if;
  elsif new.connected and not old.connected and new.connected_on is null then
    new.connected_on = (now() at time zone 'America/Edmonton')::date;
  elsif not new.connected then
    new.connected_on = null;
  end if;
  return new;
end $$;
drop trigger t_notes_connected on public.notes;
create trigger t_notes_connected before insert or update on public.notes for each row execute function public.notes_default_connected();

-- Reports: the day a candidate last changed stage, and the day a lead was won or closed.
alter table public.job_order_candidates add column stage_changed_on date;
update public.job_order_candidates set stage_changed_on = (updated_at at time zone 'America/Edmonton')::date;
alter table public.job_order_candidates
  alter column stage_changed_on set default ((now() at time zone 'America/Edmonton')::date),
  alter column stage_changed_on set not null;

create function public.joc_stage_day() returns trigger language plpgsql set search_path = public as $$
begin
  if new.stage is distinct from old.stage then
    new.stage_changed_on = (now() at time zone 'America/Edmonton')::date;
  end if;
  return new;
end $$;
create trigger t_joc_stage before update on public.job_order_candidates for each row execute function public.joc_stage_day();

create function public.lead_status_day() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_on = (now() at time zone 'America/Edmonton')::date;
  end if;
  return new;
end $$;
create trigger t_leads_status before update on public.leads for each row execute function public.lead_status_day();

-- Reports: who did it. Everything logged before this point came from Tim's old WH or his Claude chats.
update public.notes set created_by = (select id from auth.users where email = 'tim@pembrokesearch.com') where created_by is null;
update public.people set created_by = (select id from auth.users where email = 'tim@pembrokesearch.com') where created_by is null;
update public.leads set created_by = (select id from auth.users where email = 'tim@pembrokesearch.com') where created_by is null;

-- The people who can sign in, for the "whose activity" filter.
create function public.app_users() returns table (id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text from auth.users u order by u.created_at
$$;
revoke all on function public.app_users() from public, anon;
grant execute on function public.app_users() to authenticated;
