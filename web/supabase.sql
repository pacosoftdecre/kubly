-- Da eseguire una volta nell'SQL Editor del progetto Supabase di Kubly.
create table public.kubly (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  tipo text not null check (tipo in ('luoghi', 'oggetti', 'eliminato')),
  dati jsonb,
  aggiornato bigint not null default 0,
  primary key (user_id, id)
);
alter table public.kubly enable row level security;
-- Ognuno vede e tocca solo le proprie righe.
create policy "solo le proprie righe" on public.kubly for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.kubly from anon;
grant select, insert, update, delete on public.kubly to authenticated;
