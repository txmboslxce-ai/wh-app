-- LinkedIn connection requests and messages to 1st-degree connections, logged apart from InMails.
alter table public.notes drop constraint notes_kind_check;
alter table public.notes add constraint notes_kind_check
  check (kind in ('call', 'voicemail', 'email', 'inmail', 'connection', 'li_message', 'meeting', 'note'));
