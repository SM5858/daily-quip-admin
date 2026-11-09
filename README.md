# Daily Quip — admin console

A separate Next.js app and Vercel project that administers the **same Supabase
database** as the public [Daily Quip](https://github.com/SM5858/humor-project)
app.

| Page | What it does |
| --- | --- |
| `/` | Statistics about the database |
| `/media` | Create, read, update, delete AI generated captions |
| `/requests` | Read the generation log — every attempt, with each model call |
| `/prompts` | Read caption chains and their steps, update the chain **mix**, CRUD generation examples |
| `/terms` | CRUD the campus vocabulary fed into prompts |
| `/models` | CRUD LLM providers and models |
| `/images` | CRUD the avatar bucket, including uploads |
| `/users` | Read every profile; grant or revoke admin access |
| `/votes` | Read every ballot ever cast |
| `/access` | CRUD allowed signup domains and whitelisted e-mails |
| `/login` | The only route a signed-out visitor can reach |

## What the public app reads back

These are not inert admin tables — the public app consumes them on every
generation, with a fallback at each point so an empty or broken configuration
can never take the feature down:

| Table | How it is used |
| --- | --- |
| `prompt_chains` + `prompt_chain_steps` | A chain of `kind = 'caption'` is picked at random, weighted by `mix_weight`, and its steps are joined into the prompt |
| `terms` | Flavor terms are listed to the model; banned terms are listed as words to avoid |
| `generation_examples` | Few-shot pairs for the chosen chain |
| `llm_providers` + `llm_models` | The model fallback order, and the base URL to call |
| `generation_requests` + `llm_responses` | Written after every attempt, successful or not |
| `allowed_signup_domains`, `whitelisted_emails`, `app_settings` | Checked at sign-in, but only while enforcement is switched on |

Set the mix to 0/100 in `/prompts` and the next caption comes out in the other
chain's voice — that is the quickest way to see the wiring is real.

## The third app

`prompt_chains` holds two shapes of chain, told apart by a `kind` column. The
ones this page manages are `caption` chains: their steps are concatenated into a
single prompt. The other kind, `pipeline`, has steps that **run in sequence**,
each reading the output of the one before it; those are created, reordered and
executed in the
[prompt chain tool](https://github.com/SM5858/daily-quip-chains), and `/prompts`
filters them out so the mix on this page only ever describes what the public app
will actually pick.

`llm_models` is split the same way, by `modality`. Text models write captions;
image models exist for a pipeline step whose output is an image. One registry,
two consumers, and `/models` edits both.

## The wall

Every route requires a Google login **and**
`profiles.is_superadmin = true`. Three layers, none of which rely on the others:

1. **`proxy.ts`** — default deny. Only `/login` and `/auth/callback` are listed
   as public; everything else redirects a signed-out visitor.
2. **`requireSuperadmin()`** — every page and every Server Action re-reads the
   session and the flag. Server Actions accept direct POSTs, so a page-level
   check alone would not cover them.
3. **Row Level Security** — the real enforcement. This app ships **no
   `service_role` key**. It talks to Supabase with the anon key plus the
   admin's own session, so the same queries return nothing for a non-admin.
   Leaking the frontend key would give an attacker what any logged-out visitor
   already has.

## How the first admin gets in

> *If the admin area requires that flag, don't you lock yourself out?*

Yes — and that is the correct behaviour. Granting it through the app would be
the hole the wall exists to close, so the first grant happens **outside** the
app, in the Supabase SQL editor, which the project owner already controls:

```sql
update public.profiles set is_superadmin = true where email = 'you@example.com';
```

After that one statement nobody needs the SQL editor again: admins promote each
other from `/users`, and `admin_set_superadmin()` refuses to remove *your own*
access, so the room cannot be locked from the inside.

## One form, many tables

Six of the tables are the same CRUD shape, so they share one schema-driven
component instead of six near-identical pages. The table name therefore arrives
from the form, which is checked against an allowlist in
`app/platform/actions.ts` naming the writable columns and the permitted
operations per table — `prompt_chains`, for instance, allows update only, and
only of `mix_weight` and `enabled`. RLS remains the real enforcement; the
allowlist just stops a generic form from being a generic write primitive.

## Why UPDATE needs a function

The public app deliberately narrowed write access on captions:

```sql
revoke update on public.generations from anon, authenticated;
grant  update (published) on public.generations to authenticated;
```

Column privileges are checked *before* RLS and apply to the whole
`authenticated` role — which is every logged-in user. So no row policy can give
an admin permission to edit `content` without giving it to everyone. Editing
therefore goes through `admin_update_generation()`, a `SECURITY DEFINER`
function that runs as the table owner and does its own `is_superadmin()` check.
Insert and delete need no such trick and are plain policies.

## Statistics

Beyond the counters, the overview answers a few questions the raw tables do not:

- **Rolls per keeper** — generations spent per caption actually posted, i.e. how
  often people reroll before they are happy.
- **Humans vs Quipbot** — on topics where both a person and the house bot
  posted, who takes first place, and the average score of each.
- **Vote coverage** — the share of posted captions nobody has voted on at all.
- **When the campus is awake** — all activity bucketed by hour in New York time.
- **Most divisive caption** — the highest `min(upvotes, downvotes)`, i.e. the one
  that actually split the room rather than the one with the most votes.

Chart colours are slots 1 and 2 of a validated categorical palette, re-checked
against this app's own light and dark surfaces: all five checks pass in both
modes (worst all-pairs CVD ΔE 24.7 light / 26.8 dark).

## Setup

1. In the SQL editor of the **same** Supabase project the public app uses, run,
   in this order:
   1. [`supabase/admin.sql`](supabase/admin.sql) — the `is_superadmin` flag, the
      admin policies and the bootstrap grant. Change the email on the last
      statement to your own first.
   2. [`supabase/platform.sql`](supabase/platform.sql) — the prompt pipeline,
      model registry, request log and signup lists, with seed data.
   3. [`supabase/storage-admin.sql`](supabase/storage-admin.sql) — lets an admin
      manage every file in the avatar bucket, not just their own.
2. Add this app's callback to Supabase → Authentication → URL Configuration →
   Redirect URLs. It must carry no query string:
   - `http://localhost:3100/auth/callback`
   - `https://<this-app>.vercel.app/auth/callback`
3. `cp .env.example .env.local`, fill it in, then:

```bash
npm install
npm run dev -- --port 3100
```

Port 3100 keeps it clear of the public app on 3000.

## Deploying

Same four environment variables in **Vercel → Settings → Environment
Variables**. Turn off **Deployment Protection** so the page opens in Incognito —
the login wall is this app's protection, and it is the one being graded.
