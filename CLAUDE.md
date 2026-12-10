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

- **people**: everyone. No separate contact and candidate tables. One `next_follow_up` date per person; empty means parked.
- **companies**, **leads** (open, won, closed), **job_orders** (open, on_hold, placed, closed).
- **job_orders** text fields:
  - `brief` is shown as **Important notes** at the top of the page: short, the things to have in front of you.
  - `full_brief` is the **Brief** side panel: markdown with fixed sections (template in `src/components/JobPanels.tsx`). Always the current picture; when it changes, also log a note saying what changed.
  - `jd_text` plus `jd_file_path` / `jd_file_name` are the **Job description** side panel. The file sits in the private storage bucket `job-files`; Claude can't open files there from the cloud, so `jd_text` must hold the JD's text.
  - Panels open with `?panel=brief` or `?panel=jd`, like the lead panel.
- **tags**: on people, companies, leads and job orders (`person_tags`, `company_tags`, `lead_tags`, `job_order_tags`). Tags replace status columns and lists.
- **lead_people**: who is on a lead; one person is `is_chasing`.
- **job_order_candidates**: person, stage, `next_follow_up`. Stages, grouped into four phases (`PHASES` in `src/lib/data.ts`):
  - Sourcing: identified (going to contact), maybe (backup, not contacting yet), contacted (reached out, no reply yet)
  - Screening: screening (interested, we're interviewing), shortlist (would put forward, not sent yet)
  - With client: submitted, interviewing, offer, placed
  - Closed: declined (candidate said no), not_progressed (we said no), rejected (client said no)
  - Logging a call, voicemail, email or InMail with reason Search puts the person on that job order as contacted, or moves them up from identified or maybe.
- **notes**: the only log, written by people (no system entries).
  - `kind`: call, voicemail, email, inmail, meeting, note. Calls and meetings count as connected automatically; a voicemail never does. An email or InMail counts as connected once marked replied (`connected = true`), either when logged or later with the "Mark replied" link on the note.
  - `reason`: lead, job_bd, mpc, flip, search, check_in. Lead and Search link the note to a lead or job order (`lead_id`, `job_order_id`) and copy the role into `reason_detail`. Job BD and MPC take free text in `reason_detail`.
  - Also `occurred_on`, `pinned`, `connected`.
- View `person_contact`: last reached out and last connected per person.

## How it behaves

- **Today**: people whose follow-up is due. Tabs: All (default), Leads (anyone on an open lead), Clients, Warm, Candidates (by tag), Cold (everyone else). Logging with no follow-up date clears the date.
- **A lead only exists when Tim adds one.** Leads are hot client conversations, not job-chase activity. Marking a lead Won creates a job order.
- **Client badge**: a dark "Client" chip beside the name on person and company pages when the Client tag is present.
- Notes on a company page combine the company's own notes with notes on its people.
- Candidates: Pembroke candidates live in WH (job orders are the Pembroke ATS). LSS candidates stay in BEACON, which Claude never writes to without Tim's approval each time.
- Search opens with Cmd+K and covers people, companies, tags and notes.

## Design rules

- Navy `#0F2038`, cream `#F5F0E8`, page `#FAF8F4`. Source Serif 4 for headings, Inter for body.
- Tab underlines, single-line table rows, cards. Keep pages calm: Tim has pushed back on depth and clutter more than once.
- Reuse the classes in `src/styles.css` before adding new ones.

## Working with Tim

- He wants honest pushback, not agreement.
- Explain in plain words; he is not a developer. Show processes as diagrams.
- Never use double em dashes. Give times in Alberta Time.

## Not done yet

- Cloudflare build trigger (see Deploying).
- Should candidate follow-up dates on job orders show on Today? Asked, not answered.
- Add Martha Gallagher (Brand-Nu Labs, Client) when Tim gives details.
- Calendar link; phone layout check.
- Switch the morning routine (`daily-desk`) to the new WH and retire the old `use-wh` skill.
- Recommended: make the repo private.
