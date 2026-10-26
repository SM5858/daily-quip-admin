-- Daily Quip platform tables: prompt pipeline, model registry, request log and
-- signup access control. Run in the SAME Supabase project. Safe to re-run.
--
-- Read access for the public app is granted to `authenticated` (generation only
-- happens when signed in). Every write is admin-only, through the
-- `public.is_superadmin()` helper created in supabase/admin.sql.

-- ===========================================================================
-- Providers and models — the fallback chain, moved out of the code
-- ===========================================================================

create table if not exists public.llm_providers (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique,
  name       text not null,
  base_url   text not null,
  enabled    boolean not null default true,
  notes      text,
  created_at timestamptz not null default now()
);

create table if not exists public.llm_models (
  id          uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.llm_providers (id) on delete cascade,
  model_id    text not null,
  label       text not null,
  enabled     boolean not null default true,
  is_default  boolean not null default false,
  sort_order  int not null default 100,
  notes       text,
  created_at  timestamptz not null default now(),
  unique (provider_id, model_id)
);

-- ===========================================================================
-- Prompt chains — named step sequences that build a caption prompt
-- ===========================================================================

create table if not exists public.prompt_chains (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,
  name        text not null,
  description text,
  -- The "mix": relative weight when picking a chain for a generation.
  mix_weight  int not null default 50 check (mix_weight between 0 and 100),
  enabled     boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.prompt_chain_steps (
  id        uuid primary key default gen_random_uuid(),
  chain_id  uuid not null references public.prompt_chains (id) on delete cascade,
  position  int not null,
  label     text not null,
  -- {{topic}}, {{angle}}, {{terms}} and {{examples}} are filled at build time.
  template  text not null,
  enabled   boolean not null default true,
  unique (chain_id, position)
);

create table if not exists public.generation_examples (
  id         uuid primary key default gen_random_uuid(),
  chain_id   uuid references public.prompt_chains (id) on delete cascade,
  input      text not null,
  output     text not null,
  enabled    boolean not null default true,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);

-- Keeps the seed below idempotent.
create unique index if not exists generation_examples_unique
  on public.generation_examples (chain_id, input);

-- Campus vocabulary fed into the prompt, plus words to stay away from.
create table if not exists public.terms (
  id         uuid primary key default gen_random_uuid(),
  term       text not null unique,
  definition text,
  kind       text not null default 'flavor' check (kind in ('flavor', 'banned')),
  enabled    boolean not null default true,
  created_at timestamptz not null default now()
);

-- ===========================================================================
-- Request log — every attempt, including the ones that failed
-- ===========================================================================

create table if not exists public.generation_requests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users (id) on delete set null,
  daily_prompt_id bigint references public.daily_prompts (id) on delete set null,
  chain_id        uuid references public.prompt_chains (id) on delete set null,
  topic           text not null,
  user_input      text,
  prompt          text not null,
  status          text not null check (status in ('ok', 'error')),
  latency_ms      int,
  generation_id   uuid references public.generations (id) on delete set null,
  error_message   text,
  created_at      timestamptz not null default now()
);

create index if not exists generation_requests_created_idx
  on public.generation_requests (created_at desc);

create table if not exists public.llm_responses (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null references public.generation_requests (id) on delete cascade,
  attempt       int not null default 1,
  model_id      text not null,
  http_status   int,
  finish_reason text,
  output_text   text,
  error_message text,
  latency_ms    int,
  created_at    timestamptz not null default now()
);

create index if not exists llm_responses_request_idx
  on public.llm_responses (request_id);

-- ===========================================================================
-- Signup access control
-- ===========================================================================

create table if not exists public.allowed_signup_domains (
  id         uuid primary key default gen_random_uuid(),
  domain     text not null unique,
  note       text,
  enabled    boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.whitelisted_emails (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique,
  note       text,
  enabled    boolean not null default true,
  created_at timestamptz not null default now()
);

-- Small key/value store so the restriction can be switched on from the admin
-- UI instead of a redeploy. It ships OFF.
create table if not exists public.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value)
values ('enforce_signup_restrictions', 'false'::jsonb)
on conflict (key) do nothing;

-- ===========================================================================
-- Row Level Security
-- ===========================================================================

alter table public.llm_providers          enable row level security;
alter table public.llm_models             enable row level security;
alter table public.prompt_chains          enable row level security;
alter table public.prompt_chain_steps     enable row level security;
alter table public.generation_examples    enable row level security;
alter table public.terms                  enable row level security;
alter table public.generation_requests    enable row level security;
alter table public.llm_responses          enable row level security;
alter table public.allowed_signup_domains enable row level security;
alter table public.whitelisted_emails     enable row level security;
alter table public.app_settings           enable row level security;

-- Config the public app has to read in order to build a prompt.
do $$
declare t text;
begin
  foreach t in array array[
    'llm_providers', 'llm_models', 'prompt_chains', 'prompt_chain_steps',
    'generation_examples', 'terms', 'app_settings'
  ] loop
    execute format('drop policy if exists "Signed-in users read %1$s" on public.%1$I', t);
    execute format(
      'create policy "Signed-in users read %1$s" on public.%1$I
         for select to authenticated using (true)', t);

    execute format('drop policy if exists "Admins write %1$s" on public.%1$I', t);
    execute format(
      'create policy "Admins write %1$s" on public.%1$I
         for all to authenticated
         using (public.is_superadmin()) with check (public.is_superadmin())', t);
  end loop;
end $$;

-- Access control lists are admin-only, even for reading: the enforcement path
-- goes through a SECURITY DEFINER function rather than a client query.
do $$
declare t text;
begin
  foreach t in array array['allowed_signup_domains', 'whitelisted_emails'] loop
    execute format('drop policy if exists "Admins manage %1$s" on public.%1$I', t);
    execute format(
      'create policy "Admins manage %1$s" on public.%1$I
         for all to authenticated
         using (public.is_superadmin()) with check (public.is_superadmin())', t);
  end loop;
end $$;

-- The request log: you may read your own attempts, admins read everything,
-- and nobody writes directly — rows arrive through log_generation_attempt().
drop policy if exists "Members read their own requests" on public.generation_requests;
create policy "Members read their own requests"
  on public.generation_requests for select to authenticated
  using (auth.uid() = user_id or public.is_superadmin());

drop policy if exists "Admins read every llm response" on public.llm_responses;
create policy "Admins read every llm response"
  on public.llm_responses for select to authenticated
  using (public.is_superadmin());

-- ===========================================================================
-- Functions
-- ===========================================================================

-- One call at the end of a generation writes the request and every attempt it
-- made. SECURITY DEFINER so the tables need no insert policy at all.
create or replace function public.log_generation_attempt(
  p_daily_prompt_id bigint,
  p_chain_id        uuid,
  p_topic           text,
  p_user_input      text,
  p_prompt          text,
  p_status          text,
  p_latency_ms      int,
  p_generation_id   uuid,
  p_error_message   text,
  p_responses       jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request_id uuid;
  v_item       jsonb;
  v_index      int := 0;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  insert into public.generation_requests (
    user_id, daily_prompt_id, chain_id, topic, user_input, prompt,
    status, latency_ms, generation_id, error_message
  )
  values (
    auth.uid(), p_daily_prompt_id, p_chain_id, p_topic, p_user_input, p_prompt,
    p_status, p_latency_ms, p_generation_id, p_error_message
  )
  returning id into v_request_id;

  for v_item in select * from jsonb_array_elements(coalesce(p_responses, '[]'::jsonb))
  loop
    v_index := v_index + 1;
    insert into public.llm_responses (
      request_id, attempt, model_id, http_status, finish_reason,
      output_text, error_message, latency_ms
    )
    values (
      v_request_id,
      v_index,
      coalesce(v_item ->> 'model_id', 'unknown'),
      nullif(v_item ->> 'http_status', '')::int,
      v_item ->> 'finish_reason',
      v_item ->> 'output_text',
      v_item ->> 'error_message',
      nullif(v_item ->> 'latency_ms', '')::int
    );
  end loop;

  return v_request_id;
end;
$$;

revoke execute on function public.log_generation_attempt(bigint, uuid, text, text, text, text, int, uuid, text, jsonb) from public, anon;
grant execute on function public.log_generation_attempt(bigint, uuid, text, text, text, text, int, uuid, text, jsonb) to authenticated;

-- Signup gate. Returns true when the address may use the app. Admins and
-- people who already have a profile are always allowed, so turning the switch
-- on can never lock out existing users.
create or replace function public.signup_allowed(p_email text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_enforce boolean;
  v_domain  text;
begin
  select coalesce((value)::boolean, false) into v_enforce
    from public.app_settings where key = 'enforce_signup_restrictions';

  if not coalesce(v_enforce, false) then
    return true;
  end if;

  if public.is_superadmin() then
    return true;
  end if;

  if exists (select 1 from public.profiles where lower(email) = lower(p_email)
             and created_at < now() - interval '1 minute') then
    return true;
  end if;

  if exists (select 1 from public.whitelisted_emails
             where enabled and lower(email) = lower(p_email)) then
    return true;
  end if;

  v_domain := lower(split_part(p_email, '@', 2));

  return exists (select 1 from public.allowed_signup_domains
                 where enabled and lower(domain) = v_domain);
end;
$$;

revoke execute on function public.signup_allowed(text) from public, anon;
grant execute on function public.signup_allowed(text) to authenticated;

-- ===========================================================================
-- Seed
-- ===========================================================================

insert into public.llm_providers (slug, name, base_url, notes)
values ('google-ai-studio', 'Google AI Studio',
        'https://generativelanguage.googleapis.com/v1beta',
        'Free tier. Returns 503 under load, which is why more than one model is enabled.')
on conflict (slug) do nothing;

insert into public.llm_models (provider_id, model_id, label, is_default, sort_order, notes)
select p.id, m.model_id, m.label, m.is_default, m.sort_order, m.notes
from public.llm_providers p,
     (values
       ('gemini-3.6-flash', 'Gemini 3.6 Flash', true,  10, 'Primary.'),
       ('gemini-3.5-flash', 'Gemini 3.5 Flash', false, 20, 'Fallback when the primary is busy.')
     ) as m(model_id, label, is_default, sort_order, notes)
where p.slug = 'google-ai-studio'
on conflict (provider_id, model_id) do nothing;

insert into public.prompt_chains (slug, name, description, mix_weight)
values
  ('house-voice', 'House voice',
   'The original three-part prompt: who is writing, what today is about, and the rules.', 70),
  ('overheard', 'Overheard',
   'Writes the caption as a line of dialogue someone actually said on campus.', 30)
on conflict (slug) do nothing;

insert into public.prompt_chain_steps (chain_id, position, label, template)
select c.id, s.position, s.label, s.template
from public.prompt_chains c,
     (values
       (1, 'Role', 'You write short, funny captions for a Columbia University student community in New York City. The readers are undergrads: sleep-deprived, extremely online, half of them new to the city.'),
       (2, 'Topic', 'Today''s topic: "{{topic}}"{{angle}}'),
       (3, 'Vocabulary', '{{terms}}'),
       (4, 'Examples', '{{examples}}'),
       (5, 'Rules', 'Write ONE caption:
- one or two sentences, under 180 characters
- specific and observational, not a generic joke
- no hashtags, no surrounding quotation marks, at most one emoji
- good-natured; never target a real, named person

Reply with the caption text and nothing else.')
     ) as s(position, label, template)
where c.slug = 'house-voice'
on conflict (chain_id, position) do nothing;

insert into public.prompt_chain_steps (chain_id, position, label, template)
select c.id, s.position, s.label, s.template
from public.prompt_chains c,
     (values
       (1, 'Role', 'You are transcribing a single line you overheard on the Columbia University campus in New York City. It should sound like a real person talking, not a joke someone wrote.'),
       (2, 'Topic', 'The scene: "{{topic}}"{{angle}}'),
       (3, 'Vocabulary', '{{terms}}'),
       (4, 'Examples', '{{examples}}'),
       (5, 'Rules', 'Write ONE overheard line:
- one or two sentences, under 180 characters
- sounds spoken: fragments and asides are fine
- no hashtags, no surrounding quotation marks, at most one emoji
- good-natured; never name a real person

Reply with the line and nothing else.')
     ) as s(position, label, template)
where c.slug = 'overheard'
on conflict (chain_id, position) do nothing;

insert into public.terms (term, definition, kind) values
  ('Butler', 'Butler Library. The 24-hour one; the fourth floor is where people go to suffer.', 'flavor'),
  ('Low Steps', 'The wide steps in front of Low Library where everyone sits when it is warm.', 'flavor'),
  ('John Jay', 'The main dining hall.', 'flavor'),
  ('Ferris', 'The other dining hall, known for the waffle line.', 'flavor'),
  ('1020', 'The bar on Amsterdam everybody ends up at.', 'flavor'),
  ('the 1 train', 'The subway line that stops at 116th Street.', 'flavor'),
  ('Core', 'The Core Curriculum. Required humanities courses everyone complains about.', 'flavor'),
  ('NSOP', 'New Student Orientation Program.', 'flavor'),
  ('rizz', 'Overused online slang; avoid.', 'banned'),
  ('skibidi', 'Overused online slang; avoid.', 'banned'),
  ('unalive', 'Euphemism from short-form video; avoid.', 'banned')
on conflict (term) do nothing;

insert into public.generation_examples (chain_id, input, output, sort_order)
select c.id, e.input, e.output, e.sort_order
from public.prompt_chains c,
     (values
       ('The printer in the lounge', 'The lounge printer has two states: offline, and printing someone else''s forty-page reading from 2023.', 10),
       ('Waiting for the elevator in Lerner', 'Took the Lerner elevator one floor and made eye contact with four people who judged me for it.', 20)
     ) as e(input, output, sort_order)
where c.slug = 'house-voice'
on conflict (chain_id, input) do nothing;

insert into public.allowed_signup_domains (domain, note, enabled)
values ('columbia.edu', 'Students and staff.', true),
       ('barnard.edu', 'Barnard students.', true)
on conflict (domain) do nothing;

select 'tables created' as status;
