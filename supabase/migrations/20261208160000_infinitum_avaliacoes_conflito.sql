create table if not exists public.infinitum_avaliacoes_conflito (
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null,
 client_ref text not null check (length(trim(client_ref)) between 1 and 250),
 client_name text not null check (length(trim(client_name)) between 1 and 250),
 score integer null check (score is null or score between 0 and 100),
 note text null check (note is null or length(note) <= 1000),
 assessed_by uuid not null,
 assessed_by_name text not null check (length(trim(assessed_by_name)) between 1 and 180),
 created_at timestamptz not null default now()
);

create index if not exists infinitum_avaliacoes_conflito_lookup_idx
 on public.infinitum_avaliacoes_conflito (empresa_id, client_ref, created_at desc);

alter table public.infinitum_avaliacoes_conflito enable row level security;

drop policy if exists infinitum_avaliacoes_conflito_select on public.infinitum_avaliacoes_conflito;
create policy infinitum_avaliacoes_conflito_select
 on public.infinitum_avaliacoes_conflito
 for select to authenticated
 using (
  auth.uid() is not null
  and empresa_id = public.get_user_empresa_id()
 );

revoke all on public.infinitum_avaliacoes_conflito from anon, authenticated;
grant select on public.infinitum_avaliacoes_conflito to authenticated;

create or replace function public.infinitum_registrar_nivel_conflito(
 p_client_ref text,
 p_client_name text,
 p_score integer,
 p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
 v_uid uuid := auth.uid();
 v_company uuid;
 v_name text;
 v_profiles integer;
 v_id uuid;
 v_created_at timestamptz;
begin
 if v_uid is null then
  raise exception 'Sessão não identificada.' using errcode = '42501';
 end if;

 select count(*) into v_profiles
 from public.usuarios
 where auth_user_id = v_uid;

 if v_profiles <> 1 then
  raise exception 'Usuário sem vínculo único com a organização.' using errcode = '42501';
 end if;

 select empresa_id, nome into v_company, v_name
 from public.usuarios
 where auth_user_id = v_uid;

 if v_company is null or v_company <> public.get_user_empresa_id() then
  raise exception 'Organização não autorizada.' using errcode = '42501';
 end if;

 if p_client_ref is null or length(trim(p_client_ref)) not between 1 and 250 then
  raise exception 'Ficha de cliente inválida.';
 end if;
 if p_client_name is null or length(trim(p_client_name)) not between 1 and 250 then
  raise exception 'Nome do cliente inválido.';
 end if;
 if p_score is not null and (p_score < 0 or p_score > 100) then
  raise exception 'A classificação deve estar entre 0 e 100.';
 end if;
 if p_score is not null and length(trim(coalesce(p_note, ''))) < 5 then
  raise exception 'Descreva o fato observado (mínimo de 5 caracteres).';
 end if;
 if length(coalesce(p_note, '')) > 1000 then
  raise exception 'O motivo excede 1.000 caracteres.';
 end if;

 insert into public.infinitum_avaliacoes_conflito
  (empresa_id, client_ref, client_name, score, note, assessed_by, assessed_by_name)
 values
  (v_company, trim(p_client_ref), trim(p_client_name), p_score,
   nullif(trim(coalesce(p_note, '')), ''), v_uid, trim(v_name))
 returning id, created_at into v_id, v_created_at;

 return jsonb_build_object(
  'ok', true,
  'id', v_id,
  'score', p_score,
  'assessed_by_name', trim(v_name),
  'created_at', v_created_at
 );
end;
$$;

revoke all on function public.infinitum_registrar_nivel_conflito(text, text, integer, text) from public, anon;
grant execute on function public.infinitum_registrar_nivel_conflito(text, text, integer, text) to authenticated;
