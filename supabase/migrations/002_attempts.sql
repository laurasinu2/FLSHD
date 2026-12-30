-- FLSHD. Ejecutar después de 001_accounts.sql o del SQL de recuperación.
-- No modifica registros de estudio, contraseñas ni cuentas.
begin;
create table if not exists public.flshd_attempts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  attempt_id uuid not null,
  stage text not null check (stage in ('A1','A2','B1','B2','C1')),
  activity text not null check (activity in ('lesson','checkpoint')),
  activity_id text not null check (length(activity_id) between 1 and 160),
  completed_at timestamptz not null,
  score numeric(3,1) not null check (score between 0 and 10),
  stars smallint check (stars between 0 and 3),
  mistakes integer not null check (mistakes >= 0),
  passed boolean not null,
  primary key(user_id,attempt_id),
  constraint flshd_attempt_consistent check (
    (activity='lesson' and stars is not null and passed=(stars>=2))
    or (activity='checkpoint' and stars is null and passed=(mistakes=0))
  )
);
alter table public.flshd_attempts enable row level security;
do $guard$
begin
  if exists (select 1 from pg_policies where schemaname='public' and
    tablename='flshd_attempts' and policyname not in ('attempt_read_own','attempt_add_own')) then
    raise exception 'Revisa las otras políticas de flshd_attempts antes de continuar';
  end if;
end;
$guard$;
revoke all on public.flshd_attempts from public, anon, authenticated;
grant select,insert on public.flshd_attempts to authenticated;
drop policy if exists attempt_read_own on public.flshd_attempts;
create policy attempt_read_own on public.flshd_attempts for select to authenticated
  using ((select auth.uid())=user_id);
drop policy if exists attempt_add_own on public.flshd_attempts;
create policy attempt_add_own on public.flshd_attempts for insert to authenticated
  with check ((select auth.uid())=user_id);
create index if not exists flshd_attempts_history on public.flshd_attempts
  (user_id,completed_at desc,attempt_id desc);
notify pgrst,'reload schema';
commit;
select relrowsecurity as rls_activa,
  has_table_privilege('anon','public.flshd_attempts','select') as lectura_anonima,
  has_table_privilege('authenticated','public.flshd_attempts','insert') as permite_registrar
from pg_class where oid='public.flshd_attempts'::regclass;
