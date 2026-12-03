create table public.infinitum_decisoes_identidade_v1 (
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 principal_ref text not null,
 alias_ref text not null,
 decisao text not null check(decisao in ('vincular','separar')),
 motivo text not null check(char_length(trim(motivo)) between 8 and 1000),
 criado_por uuid not null default auth.uid(),
 created_at timestamptz not null default now(),
 revogado_em timestamptz,
 revogado_por uuid,
 motivo_revogacao text check(motivo_revogacao is null or char_length(trim(motivo_revogacao)) between 8 and 1000),
 check(principal_ref<>alias_ref),
 check((revogado_em is null and revogado_por is null and motivo_revogacao is null) or (revogado_em is not null and revogado_por is not null and motivo_revogacao is not null))
);
create unique index infinitum_decisoes_identidade_pair_active on public.infinitum_decisoes_identidade_v1(empresa_id,least(principal_ref,alias_ref),greatest(principal_ref,alias_ref)) where revogado_em is null;
create index infinitum_decisoes_identidade_empresa on public.infinitum_decisoes_identidade_v1(empresa_id);
alter table public.infinitum_decisoes_identidade_v1 enable row level security;
revoke all on public.infinitum_decisoes_identidade_v1 from public,anon,authenticated;
grant select on public.infinitum_decisoes_identidade_v1 to authenticated;
grant insert(empresa_id,principal_ref,alias_ref,decisao,motivo) on public.infinitum_decisoes_identidade_v1 to authenticated;
grant update(revogado_em,revogado_por,motivo_revogacao) on public.infinitum_decisoes_identidade_v1 to authenticated;
grant all on public.infinitum_decisoes_identidade_v1 to service_role;
create function public.infinitum_identidade_ref_valida(p_empresa uuid,p_ref text)
returns boolean language sql stable security invoker set search_path='' as $$
select coalesce(p_empresa=(select public.get_user_empresa_id()) and (select auth.uid()) is not null and case split_part(p_ref,':',1)
 when 'h' then exists(select 1 from public.clientes_operacao x where x.empresa_id=p_empresa and x.id::text=substring(p_ref from 3))
 when 'p' then exists(select 1 from public.processos x where x.empresa_id=p_empresa and x.id::text=substring(p_ref from 3))
 when 's' then exists(select 1 from public.infinitum_complementos_cliente_v1 x where x.empresa_id=p_empresa and x.id::text=substring(p_ref from 3))
 when 'n' then exists(select 1 from public.crm_negocios x where x.empresa_id=p_empresa and x.id::text=substring(p_ref from 3))
 when 'f' then exists(select 1 from public.crm_receber x where x.empresa_id=p_empresa and x.id::text=substring(p_ref from 3))
 when 'o' then exists(select 1 from public.infinitum_ocorrencias_financeiras_v1 x where x.empresa_id=p_empresa and x.id::text=substring(p_ref from 3))
 else false end,false)
$$;
revoke all on function public.infinitum_identidade_ref_valida(uuid,text) from public,anon;
grant execute on function public.infinitum_identidade_ref_valida(uuid,text) to authenticated,service_role;
create function public.infinitum_identidade_admin(p_empresa uuid)
returns boolean language sql stable security invoker set search_path='' as $$
select coalesce((select auth.uid()) is not null and (select auth.jwt()->>'client_id') is null and p_empresa=(select public.get_user_empresa_id()) and exists(
 select 1 from public.usuarios u where u.auth_user_id=(select auth.uid()) and u.empresa_id=p_empresa and (
 lower(trim(regexp_replace(coalesce(u.role,''),'[[:space:]_-]+',' ','g'))) in ('admin','administrador','superadmin','super admin')
 or lower(trim(regexp_replace(coalesce(u.cargo,''),'[[:space:]_-]+',' ','g'))) in ('admin','administrador','superadmin','super admin')
 )),false)
$$;
revoke all on function public.infinitum_identidade_admin(uuid) from public,anon;
grant execute on function public.infinitum_identidade_admin(uuid) to authenticated,service_role;
create policy identidade_read on public.infinitum_decisoes_identidade_v1 for select to authenticated using ((select auth.uid()) is not null and empresa_id=(select public.get_user_empresa_id()));
create policy identidade_insert on public.infinitum_decisoes_identidade_v1 for insert to authenticated with check (
 public.infinitum_identidade_admin(empresa_id) and criado_por=(select auth.uid()) and revogado_em is null
 and public.infinitum_identidade_ref_valida(empresa_id,principal_ref) and public.infinitum_identidade_ref_valida(empresa_id,alias_ref)
);
create policy identidade_revoke on public.infinitum_decisoes_identidade_v1 for update to authenticated using (
 public.infinitum_identidade_admin(empresa_id) and revogado_em is null
) with check (public.infinitum_identidade_admin(empresa_id) and revogado_em is not null and revogado_por=(select auth.uid()));
comment on table public.infinitum_decisoes_identidade_v1 is 'Decisões auditáveis e reversíveis de vínculo de fontes, sem exclusão de vendas ou cadastros. Não equivale a confirmação bancária ou documental automática.';
;