-- Voicemail: counts as reaching out, never as connected (the connected trigger only covers calls and meetings).
alter table public.notes drop constraint notes_kind_check;
alter table public.notes add constraint notes_kind_check
  check (kind in ('call', 'voicemail', 'email', 'inmail', 'meeting', 'note'));
