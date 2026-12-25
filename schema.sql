create table public.memories (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  fact text not null check (char_length(fact) between 1 and 1000),
  created_at timestamptz not null default now()
);
create table public.messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  role text not null check (role in ('user','model')),
  content text not null,
  created_at timestamptz not null default now()
);
alter table public.memories enable row level security;
alter table public.messages enable row level security;
create policy own_memories on public.memories for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_messages on public.messages for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.memories, public.messages from anon;
grant select, insert, update, delete on public.memories, public.messages to authenticated;
