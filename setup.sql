-- Grow · cole tudo isto no SQL Editor do Supabase e clique em Run

create table if not exists public.docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  col text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, col, id)
);

alter table public.docs enable row level security;

drop policy if exists "cada um ve so o seu" on public.docs;
create policy "cada um ve so o seu" on public.docs
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

alter table public.docs replica identity full;
alter publication supabase_realtime add table public.docs;

insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', false)
on conflict (id) do nothing;

drop policy if exists "fotos de cada um" on storage.objects;
create policy "fotos de cada um" on storage.objects
  for all to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Permissões de acesso pela API (necessário em projetos novos)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
