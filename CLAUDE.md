# WH app: notes for Claude

Read this before changing anything. Update it at the end of any session that changes how the app works, so the next chat starts from the truth.

## What this is

WH is Tim Dunn's own contact knowledge base and sales tool, growing into the ATS/CRM for Pembroke Search (led by Jessica). It replaces the old WH. Goals: everyone Tim meets is logged, follow-ups are simple, and nothing is bolted on.

- Live app: https://app.wessexhouse.ca
- Repo: `txmboslxce-ai/wh-app`, branch `main`
- Database: Supabase project `wh-app`, id `bbqizdvfkdgggzfweupj`, region ca-central-1, Wessex House org
- Hosting: Cloudflare Worker `wh-app` serving static files (see `wrangler.jsonc`)
- Design mock-ups: https://claude.ai/artifact/KFnWTSJF3nndn6qB8T2Dy3 (canvas "WH redesign")

Do not confuse it with:

- **Old WH** (crm.wessexhouse.ca, Supabase project `npfpubpqqsegukbpwyjr`, repo `wessex-house-crm`). Read-only archive since 10 Dec 2026. The good data was migrated (132 people chosen by Tim, their companies, notes, 8 open leads); everyone else stays there. Pull someone across one at a time only if Tim asks. Old people keep their old ids in the new database.
- **BEACON** (visiwa.co). Unrelated to this app. Never mention WH or Wessex House there.

## Stack

Vite 5, React 18, TypeScript 5 (strict), react-router-dom 6, @supabase/supabase-js 2. No UI library: all styling is in `src/styles.css`.

- `npm run build` runs the type-check and the build. Run it before every commit.
- Build variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (set in Cloudflare, and in a local `.env`).
- Sign-in is Supabase Auth with email and password. Tim creates logins in the Supabase dashboard.

## Deploying

Push to `main`. As of 9 Dec 2026, pushes do **not** start a Cloudflare build on their own, so Tim deploys by hand (Cloudflare, wh-app worker, Deployments, deploy from `main`). After pushing, tell him a manual deploy is needed. If the Cloudflare connector has Workers Scripts and Workers CI access, fix the build trigger and delete this paragraph.

## Database rules

- Schema lives in `supabase/migrations/`. For any schema change, add a numbered migration file **and** apply it with the Supabase connector's `apply_migration`. Keep the two in step.
- Security: every table has one policy, "signed in", giving signed-in users full access. Tim and Jessica both see everything.
- The Supabase API cannot be reached from Claude's cloud shell. Check things with SQL through the connector instead of curl.
- **Embeds must name the link when two tables are related more than one way**, or the page fails with "more than one relationship was found":
  - notes to people: `people!notes_person_id_fkey` (notes also has `about_person_id`)
  - job orders to people: `people!job_orders_client_contact_id_fkey` (candidates also link them)

## Data model

- **people**: everyone. No separate contact and candidate tables. One `next_follow_up` date per person; empty means parked. `mpc_pitch` is the blurb used when marketing them.
- **companies**, **leads** (open, won, closed), **job_orders** (open, on_hold, placed, closed).
- **leads** carry the same knowledge fields as a job order, so a lead is the source of truth before a job order exists:
  - `what_we_know` is the short box (it becomes the job order's Important notes).
  - `full_brief`, `jd_text`, `jd_file_path`, `jd_file_name` work exactly as on job orders. Lead JD files sit under `leads/<lead id>/` in the `job-files` bucket.
  - The lead panel has three tabs: Lead, Brief, Job description (`?open=<id>&tab=brief|jd`). `BriefBody` and `JdBody` in `JobPanels.tsx` serve both tables.
- **lead_candidates**: potential candidates on a lead (person, `why`, `specced_on`). No `specced_on` means "To spec in". The Leads list shows "1 to spec in · 2 specced in" on the row.
- **Winning a lead** copies what we know, the brief, the JD and the candidates to the new job order: specced in becomes `submitted`, to spec in becomes `identified`.
- **job_orders** text fields:
  - `brief` is shown as **Important notes** at the top of the page: short, the things to have in front of you.
  - `full_brief` is the **Brief** side panel: markdown with fixed sections (template in `src/components/JobPanels.tsx`). Always the current picture; when it changes, also log a note saying what changed.
  - `jd_text` plus `jd_file_path` / `jd_file_name` are the **Job description** side panel. The file sits in the private storage bucket `job-files`; Claude can't open files there from the cloud, so `jd_text` must hold the JD's text.
  - Panels open with `?panel=brief` or `?panel=jd`, like the lead panel.
- **tags**: on people, companies, leads and job orders (`person_tags`, `company_tags`, `lead_tags`, `job_order_tags`). Tags replace status columns and lists.
- **MPCs**: a person tagged `MPC` is being marketed. There is no MPC table. Who they went to comes from notes with reason `mpc` and `about_person_id` set to the candidate (the log box picks the candidate from MPC-tagged people and copies their name into `reason_detail`). Removing the tag moves them to Past.
- **lead_people**: who is on a lead; one person is `is_chasing`.
- **job_order_candidates**: person, stage, `next_follow_up`. Stages, grouped into four phases (`PHASES` in `src/lib/data.ts`):
  - Sourcing: identified (going to contact), maybe (backup, not contacting yet), contacted (reached out, no reply yet)
  - Screening: screening (interested, we're interviewing), shortlist (would put forward, not sent yet)
  - With client: submitted, interviewing, offer, placed
  - Closed: declined (candidate said no), not_progressed (we said no), rejected (client said no)
  - Logging a call, voicemail, email or InMail with reason Search puts the person on that job order as contacted, or moves them up from identified or maybe.
- **notes**: the only log, written by people (no system entries).
  - `kind`: call, voicemail, email, inmail, connection (LinkedIn connection request with a note), li_message (LinkedIn message to a 1st-degree connection), meeting, note. The log box groups them as LinkedIn, Email, Phone, Other (`KIND_GROUPS`). Calls and meetings count as connected automatically; a voicemail never does, and nor does a connection request being accepted. An email, InMail, connection request or LinkedIn message counts as connected once marked replied (`connected = true`), either when logged or later with the "Mark replied" link on the note.
  - `reason`: lead, job_bd, mpc, flip, search, check_in. Lead and Search link the note to a lead or job order (`lead_id`, `job_order_id`) and copy the role into `reason_detail`. Job BD and MPC take free text in `reason_detail`.
  - Also `occurred_on`, `pinned`, `connected`.
  - `connected_on` is the day the connect happened, set by a trigger: the note's own date for calls, meetings and messages logged as replied; today (Alberta) when a message is marked replied later. Reports count connects on this day.
  - `created_by` is who logged it. Notes written through the Supabase connector have no signed-in user, so the `wh-app` skill must pass `created_by`.
- View `person_contact`: last reached out and last connected per person.
- Dates kept for reports, all set by triggers: `job_order_candidates.stage_changed_on` (last stage move; recorded, not shown yet) and `leads.status_changed_on` (won or closed day).
- `people.created_by` and `leads.created_by` default to the signed-in user. Function `app_users()` lists the logins (id, email) for the Reports filter; it is deliberately callable by signed-in users only.

## How it behaves

- **Today**: people whose follow-up is due. Tabs: All (default), Leads (anyone on an open lead), Clients, Warm, Candidates (by tag), Cold (everyone else). Logging with no follow-up date clears the date.
- **A lead only exists when Tim adds one.** Leads are hot client conversations, not job-chase activity. Marking a lead Won creates a job order.
- **Client badge**: a dark "Client" chip beside the name on person and company pages when the Client tag is present.
- Notes on a company page combine the company's own notes with notes on its people.
- Candidates: Pembroke candidates live in WH (job orders are the Pembroke ATS). LSS candidates stay in BEACON, which Claude never writes to without Tim's approval each time.
- Search opens with Cmd+K and covers people, companies, tags and notes.
- **MPCs page** (`/mpcs`): Marketing and Past tabs, same row format as Leads. The panel (`?open=<person id>`) has the pitch and the Marketed to list. "+ Market to someone" opens that person's page with the log box set to MPC and the candidate (`/people/<id>?mpc=<candidate id>`). "Add lead" on a reply opens Add lead with the hiring manager filled in and attaches the candidate to the new lead as specced in.
- **Reports page** (`/reports`): all the maths is in `buildReport` in `src/lib/report.ts`, a plain function, so test it there.
  - Outreach is calls, voicemails, emails, InMails, connection requests and LinkedIn messages. Notes logged as InMail before 10 Dec 2026 may really be connection requests or messages; they can't be told apart. Reason Search is recruitment; everything else, including no reason, is BD.
  - A connect is any note with `connected`, counted on `connected_on`.
  - People added uses `people.created_at`. The 132 people migrated from the old WH were re-dated to their first note so they don't all count as added on 10 Dec 2026.
  - Rows are read with `fetchAll` (`src/lib/fetchAll.ts`) because Supabase returns 1,000 rows at most per request.
  - Chart colours `#3562A8` (BD) and `#C77F3A` (Recruitment) were checked for colour-blind separation; keep them.

## Design rules

- Navy `#0F2038`, cream `#F5F0E8`, page `#FAF8F4`. Source Serif 4 for headings, Inter for body.
- Tab underlines, single-line table rows, cards. Keep pages calm: Tim has pushed back on depth and clutter more than once.
- Reuse the classes in `src/styles.css` before adding new ones.
- **Phone layout** lives in one block at the end of `src/styles.css` (`@media (max-width: 760px)`), so the desktop never changes when it does. On phones: the nav is a top bar with the page links scrolling sideways, tabs scroll instead of wrapping, table headers are hidden and each `.trow` stacks (first cell on its own line, the rest flow underneath), and inputs are 16px so iPhone doesn't zoom. Because headers are hidden, put a short label in a `<span className="m-only">` (only shown on phones), e.g. "Last 5 Dec", "Next Fri 11 Dec". Check new pages at 390px wide.

## Working with Tim

- He wants honest pushback, not agreement.
- Explain in plain words; he is not a developer. Show processes as diagrams.
- Never use double em dashes. Give times in Alberta Time.

## Not done yet

- Cloudflare build trigger (see Deploying).
- Reports: no daily target line yet (Tim hasn't given a number). Stage-move dates are recorded but nothing shows them.
- Existing MPC notes from the old WH have no candidate linked, so they don't appear on the MPCs page.
- Should candidate follow-up dates on job orders show on Today? Asked, not answered.
- Add Martha Gallagher (Brand-Nu Labs, Client) when Tim gives details.
- Calendar link. No way to sign out on a phone yet (the sign-out link is hidden there, as before).
- Switch the morning routine (`daily-desk`) to the new WH and retire the old `use-wh` skill.
- Recommended: make the repo private.
