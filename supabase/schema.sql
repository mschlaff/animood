-- animood cloud save. Run in the Supabase SQL editor. Safe to run again.
create table if not exists public.user_data (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  value jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.user_data enable row level security;

-- Each person can only see and change their own rows.
drop policy if exists "own rows select" on public.user_data;
create policy "own rows select" on public.user_data for select using (auth.uid() = user_id);
drop policy if exists "own rows insert" on public.user_data;
create policy "own rows insert" on public.user_data for insert with check (auth.uid() = user_id);
drop policy if exists "own rows update" on public.user_data;
create policy "own rows update" on public.user_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own rows delete" on public.user_data;
create policy "own rows delete" on public.user_data for delete using (auth.uid() = user_id);

-- Lets a signed-in person delete their own account. Their user_data rows go with it (on delete cascade).
-- Run this once too if you set the project up before account deletion existed.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
