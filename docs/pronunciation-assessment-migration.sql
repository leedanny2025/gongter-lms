-- Review before applying to an isolated Supabase project. Never run against production without approval.
create table if not exists public.pronunciation_assessments (
  id text primary key,
  student_id text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists pronunciation_assessments_student_created_idx
  on public.pronunciation_assessments (student_id, created_at desc);
alter table public.pronunciation_assessments enable row level security;
-- No browser-facing policy. All access is via authenticated LMS server routes and a server-only key.
