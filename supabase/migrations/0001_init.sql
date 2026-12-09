-- WH: people, companies, notes, tags, leads and job orders.
-- Everyone signed in sees and edits everything (Tim and Jessica).

create extension if not exists pg_trgm;

-- Tags --------------------------------------------------------------------
create table tags (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create unique index tags_name_key on tags (lower(name));

-- Companies ---------------------------------------------------------------
create table companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text,
  website text,
  linkedin text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index companies_name_trgm on companies using gin (name gin_trgm_ops);

-- People (contacts and candidates are the same thing) ---------------------
create table people (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  title text,
  company_id uuid references companies(id) on delete set null,
  location text,
  email text,
  phone text,
  linkedin text,
  next_follow_up date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index people_company_idx on people (company_id);
create index people_next_idx on people (next_follow_up);
create index people_name_trgm on people using gin (full_name gin_trgm_ops);

-- Leads: hot information tied to a person -------------------------------
create table leads (
  id uuid primary key default gen_random_uuid(),
  role text not null,
  company_id uuid references companies(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'won', 'closed')),
  what_we_know text,
  opened_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table lead_people (
  lead_id uuid not null references leads(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  is_chasing boolean not null default false,
  primary key (lead_id, person_id)
);
create unique index lead_people_one_chasing on lead_people (lead_id) where is_chasing;

-- Job orders ---------------------------------------------------------------
create table job_orders (
  id uuid primary key default gen_random_uuid(),
  role text not null,
  company_id uuid references companies(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'on_hold', 'placed', 'closed')),
  location text,
  fee text,
  fee_note text,
  salary text,
  salary_note text,
  brief text,
  client_contact_id uuid references people(id) on delete set null,
  client_follow_up date,
  client_follow_up_reason text,
  lead_id uuid references leads(id) on delete set null,
  opened_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table job_order_candidates (
  job_order_id uuid not null references job_orders(id) on delete cascade,
  person_id uuid not null references people(id) on delete cascade,
  stage text not null default 'longlist'
    check (stage in ('longlist', 'submitted', 'interviewing', 'offer', 'placed', 'rejected')),
  next_follow_up date,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (job_order_id, person_id)
);

-- Tag links (every record type is taggable) --------------------------------
create table person_tags  (person_id uuid references people(id) on delete cascade,      tag_id uuid references tags(id) on delete cascade, primary key (person_id, tag_id));
create table company_tags (company_id uuid references companies(id) on delete cascade,  tag_id uuid references tags(id) on delete cascade, primary key (company_id, tag_id));
create table lead_tags    (lead_id uuid references leads(id) on delete cascade,         tag_id uuid references tags(id) on delete cascade, primary key (lead_id, tag_id));
create table job_order_tags (job_order_id uuid references job_orders(id) on delete cascade, tag_id uuid references tags(id) on delete cascade, primary key (job_order_id, tag_id));

-- Notes: the only log. Written by people, never by the system. ---------------
create table notes (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'note' check (kind in ('call', 'email', 'inmail', 'meeting', 'note')),
  reason text check (reason in ('lead', 'job_bd', 'mpc', 'flip', 'check_in')),
  reason_detail text,
  body text not null default '',
  connected boolean not null default false,  -- a call, a meeting or a reply from them
  occurred_on date not null default current_date,
  pinned boolean not null default false,
  person_id uuid references people(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  lead_id uuid references leads(id) on delete set null,
  job_order_id uuid references job_orders(id) on delete set null,
  about_person_id uuid references people(id) on delete set null, -- MPC: the candidate marketed
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  check (person_id is not null or company_id is not null or job_order_id is not null)
);
create index notes_person_idx on notes (person_id, occurred_on desc);
create index notes_company_idx on notes (company_id, occurred_on desc);
create index notes_lead_idx on notes (lead_id);
create index notes_job_order_idx on notes (job_order_id);
create index notes_body_trgm on notes using gin (body gin_trgm_ops);

-- Company of a note written on a person, for the company notes list
create view notes_with_company as
select n.*, coalesce(n.company_id, p.company_id) as effective_company_id
from notes n left join people p on p.id = n.person_id;

-- Last reached out / last connected per person -------------------------------
create view person_contact as
select p.id as person_id,
  (select max(occurred_on) from notes n where n.person_id = p.id and n.kind <> 'note') as last_reached_out,
  (select n.kind from notes n where n.person_id = p.id and n.kind <> 'note' order by occurred_on desc, created_at desc limit 1) as last_reached_out_kind,
  (select max(occurred_on) from notes n where n.person_id = p.id and n.connected) as last_connected,
  (select n.kind from notes n where n.person_id = p.id and n.connected order by occurred_on desc, created_at desc limit 1) as last_connected_kind
from people p;

-- Keep updated_at fresh ------------------------------------------------------
create function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger t_companies before update on companies for each row execute function touch_updated_at();
create trigger t_people before update on people for each row execute function touch_updated_at();
create trigger t_leads before update on leads for each row execute function touch_updated_at();
create trigger t_job_orders before update on job_orders for each row execute function touch_updated_at();
create trigger t_joc before update on job_order_candidates for each row execute function touch_updated_at();

-- Calls and meetings count as connected unless said otherwise
create function notes_default_connected() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.kind in ('call', 'meeting') and new.connected = false then
    new.connected = true;
  end if;
  return new;
end $$;
create trigger t_notes_connected before insert on notes for each row execute function notes_default_connected();

-- Access: signed-in users only ------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['tags','companies','people','leads','lead_people','job_orders','job_order_candidates',
                           'person_tags','company_tags','lead_tags','job_order_tags','notes']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "signed in" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

alter view notes_with_company set (security_invoker = true);
alter view person_contact set (security_invoker = true);
