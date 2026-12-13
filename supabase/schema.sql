-- InovaAnalytics: perfis de acesso com liberação manual.
-- Rode no Supabase (SQL Editor) uma vez. Depois, para virar administrador:
--   update public.perfis set papel = 'admin', liberado = true where email = 'seu@email.com';

create table if not exists public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nome text,
  organizacao text,
  liberado boolean not null default false,
  papel text not null default 'cliente' check (papel in ('cliente', 'admin')),
  -- null = todas as cidades; senão, lista de slugs (ex.: {salvador,recife})
  cidades text[],
  validade date,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists perfis_email_idx on public.perfis (lower(email));

-- Cria o perfil (bloqueado) quando alguém se cadastra.
create or replace function public.novo_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, email, nome, organizacao)
  values (new.id, new.email, new.raw_user_meta_data ->> 'nome', new.raw_user_meta_data ->> 'organizacao')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.novo_perfil();

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where id = auth.uid() and papel = 'admin' and liberado);
$$;

-- Impede que um cliente mude o próprio acesso (só admin altera liberado, papel, cidades e validade).
create or replace function public.protege_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then
    new.liberado := old.liberado; new.papel := old.papel; new.cidades := old.cidades;
    new.validade := old.validade; new.email := old.email;
  end if;
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists protege_perfil on public.perfis;
create trigger protege_perfil before update on public.perfis
  for each row execute function public.protege_perfil();

alter table public.perfis enable row level security;

drop policy if exists "ver o próprio perfil" on public.perfis;
create policy "ver o próprio perfil" on public.perfis for select using (id = auth.uid() or public.eh_admin());

drop policy if exists "editar o próprio perfil" on public.perfis;
create policy "editar o próprio perfil" on public.perfis for update using (id = auth.uid() or public.eh_admin());

drop policy if exists "admin remove perfis" on public.perfis;
create policy "admin remove perfis" on public.perfis for delete using (public.eh_admin());

-- Registro de uso (cidade e aba acessadas), para saber o que os clientes usam.
create table if not exists public.acessos (
  id bigint generated always as identity primary key,
  usuario uuid not null references auth.users (id) on delete cascade,
  cidade text not null,
  recurso text not null,
  criado_em timestamptz not null default now()
);
alter table public.acessos enable row level security;
drop policy if exists "registrar o próprio acesso" on public.acessos;
create policy "registrar o próprio acesso" on public.acessos for insert with check (usuario = auth.uid());
drop policy if exists "admin vê acessos" on public.acessos;
create policy "admin vê acessos" on public.acessos for select using (public.eh_admin());
