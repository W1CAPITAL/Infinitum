
-- The original workbook is immutable. Corrections are append-only and tenant-scoped.
create table public.infinitum_planilha_edicoes (
 id bigint generated always as identity primary key,
 empresa_id uuid not null references public.empresas(id),
 linha_id bigint not null references public.infinitum_planilha_linhas(id),
 celulas jsonb not null check(jsonb_typeof(celulas)='array' and octet_length(celulas::text)<=250000),
 motivo text not null check(char_length(trim(motivo)) between 5 and 1000),
 criado_por uuid not null,
 criado_em timestamptz not null default now()
);
alter table public.infinitum_planilha_edicoes enable row level security;
create policy infinitum_edicoes_select on public.infinitum_planilha_edicoes for select to authenticated using (auth.uid() is not null and empresa_id=(select public.get_user_empresa_id()));
revoke all on public.infinitum_planilha_edicoes from public,anon,authenticated;
grant select on public.infinitum_planilha_edicoes to authenticated;
grant all on public.infinitum_planilha_edicoes to service_role;
create index infinitum_edicoes_linha_idx on public.infinitum_planilha_edicoes(linha_id,id desc);
create policy infinitum_lotes_admin_insert on public.infinitum_planilha_lotes as restrictive for insert to authenticated with check (
 exists(select 1 from public.usuarios u where u.auth_user_id=auth.uid() and u.empresa_id=infinitum_planilha_lotes.empresa_id
 and (lower(trim(coalesce(u.role,''))) in ('admin','administrador','superadmin','super admin') or lower(trim(coalesce(u.cargo,''))) in ('admin','administrador','superadmin','super admin')))
);
create policy infinitum_linhas_admin_insert on public.infinitum_planilha_linhas as restrictive for insert to authenticated with check (
 exists(select 1 from public.usuarios u where u.auth_user_id=auth.uid() and u.empresa_id=infinitum_planilha_linhas.empresa_id
 and (lower(trim(coalesce(u.role,''))) in ('admin','administrador','superadmin','super admin') or lower(trim(coalesce(u.cargo,''))) in ('admin','administrador','superadmin','super admin')))
);
create view public.infinitum_planilha_registros with (security_invoker=true) as
select r.id,r.empresa_id,r.lote_id,r.aba,r.linha,
 coalesce(e.celulas,r.celulas) as celulas, r.celulas as celulas_originais,
 lower(coalesce(e.celulas,r.celulas)::text) as busca,
 e.id as edicao_id,e.motivo as motivo_edicao,e.criado_em as editado_em
from public.infinitum_planilha_linhas r
left join lateral (select x.id,x.celulas,x.motivo,x.criado_em from public.infinitum_planilha_edicoes x where x.linha_id=r.id and x.empresa_id=r.empresa_id order by x.id desc limit 1) e on true;
revoke all on public.infinitum_planilha_registros from public,anon,authenticated;
grant select on public.infinitum_planilha_registros to authenticated,service_role;
create function infinitum_private.editar_linha_importada(p_linha_id bigint,p_edicao_id bigint,p_celulas jsonb,p_motivo text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_empresa uuid; v_linha public.infinitum_planilha_linhas%rowtype; v_edicao bigint; v_id bigint;
begin
 if v_user is null or auth.jwt()->>'client_id' is not null then raise exception 'Sessao interativa autorizada obrigatoria.'; end if;
 select u.empresa_id into v_empresa from public.usuarios u where u.auth_user_id=v_user and u.empresa_id is not null
 and (lower(trim(coalesce(u.role,''))) in ('admin','administrador','superadmin','super admin') or lower(trim(coalesce(u.cargo,''))) in ('admin','administrador','superadmin','super admin'));
 if v_empresa is null or (select count(*) from public.usuarios u where u.auth_user_id=v_user and u.empresa_id is not null)<>1 then raise exception 'Perfil administrador da empresa obrigatorio.'; end if;
 if char_length(trim(coalesce(p_motivo,''))) not between 5 and 1000 then raise exception 'Informe o motivo da correcao.'; end if;
 if p_celulas is null or jsonb_typeof(p_celulas)<>'array' or octet_length(p_celulas::text)>250000 or jsonb_array_length(p_celulas)>16384
 or exists(select 1 from jsonb_array_elements(p_celulas) c where jsonb_typeof(c) not in ('null','string','number','boolean')) then raise exception 'Celulas invalidas.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('infinitum-edicao:'||p_linha_id::text,0));
 select * into v_linha from public.infinitum_planilha_linhas where id=p_linha_id and empresa_id=v_empresa;
 if not found then raise exception 'Registro nao encontrado na empresa.'; end if;
 select id into v_edicao from public.infinitum_planilha_edicoes where linha_id=p_linha_id and empresa_id=v_empresa order by id desc limit 1;
 if v_edicao is distinct from p_edicao_id then raise exception 'Registro alterado por outro usuario; atualize antes de editar.'; end if;
 insert into public.infinitum_planilha_edicoes(empresa_id,linha_id,celulas,motivo,criado_por) values(v_empresa,p_linha_id,p_celulas,trim(p_motivo),v_user) returning id into v_id;
 return jsonb_build_object('ok',true,'edicao_id',v_id);
end $$;
revoke all on function infinitum_private.editar_linha_importada(bigint,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function infinitum_private.editar_linha_importada(bigint,bigint,jsonb,text) to authenticated;
create function public.infinitum_editar_linha_importada(p_linha_id bigint,p_edicao_id bigint,p_celulas jsonb,p_motivo text) returns jsonb
language sql security invoker set search_path='' as $$select infinitum_private.editar_linha_importada(p_linha_id,p_edicao_id,p_celulas,p_motivo)$$;
revoke all on function public.infinitum_editar_linha_importada(bigint,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.infinitum_editar_linha_importada(bigint,bigint,jsonb,text) to authenticated;
