-- Preserve a record of every historical/cadastro correction; never change provenance.
create table public.infinitum_historico_edicoes_v1 (
 id bigint generated always as identity primary key,
 empresa_id uuid not null references public.empresas(id),
 cliente_operacao_id uuid not null references public.clientes_operacao(id),
 aba text, ordem bigint, anterior jsonb not null, novo jsonb not null,
 motivo text not null check(char_length(trim(motivo)) between 5 and 1000),
 criado_por uuid not null, criado_em timestamptz not null default now()
);
alter table public.infinitum_historico_edicoes_v1 enable row level security;
revoke all on public.infinitum_historico_edicoes_v1 from public,anon,authenticated;
grant select on public.infinitum_historico_edicoes_v1 to authenticated;
grant all on public.infinitum_historico_edicoes_v1 to service_role;
create policy historico_edicoes_read on public.infinitum_historico_edicoes_v1 for select to authenticated using (auth.uid() is not null and empresa_id=(select public.get_user_empresa_id()));
create index historico_edicoes_cliente_idx on public.infinitum_historico_edicoes_v1(empresa_id,cliente_operacao_id,id desc);
create function infinitum_private.editar_historico(p_cliente uuid,p_aba text,p_ordem bigint,p_expected jsonb,p_patch jsonb,p_motivo text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_empresa uuid; c public.clientes_operacao%rowtype; old_record jsonb; new_record jsonb; path text[]; k text; v jsonb; v_id bigint;
begin
 if v_user is null or auth.jwt()->>'client_id' is not null then raise exception 'Sessão interativa obrigatória.'; end if;
 select u.empresa_id into v_empresa from public.usuarios u where u.auth_user_id=v_user and u.empresa_id is not null
 and (lower(trim(coalesce(u.role,''))) in ('admin','administrador','superadmin','super admin') or lower(trim(coalesce(u.cargo,''))) in ('admin','administrador','superadmin','super admin'));
 if v_empresa is null or (select count(*) from public.usuarios u where u.auth_user_id=v_user and u.empresa_id is not null)<>1 then raise exception 'Perfil administrador da empresa obrigatório.'; end if;
 if char_length(trim(coalesce(p_motivo,''))) not between 5 and 1000 then raise exception 'Informe o motivo da correção.'; end if;
 if p_patch is null or jsonb_typeof(p_patch)<>'object' or p_patch='{}'::jsonb or octet_length(p_patch::text)>32000 then raise exception 'Alteração inválida.'; end if;
 select * into c from public.clientes_operacao where id=p_cliente and empresa_id=v_empresa for update;
 if not found then raise exception 'Cadastro não encontrado na empresa.'; end if;
 if p_aba is null then
  if p_ordem is not null then raise exception 'Identificador inválido.'; end if;
  old_record:=jsonb_build_object('cliente',c.cliente,'banco',c.banco);
  for k,v in select * from jsonb_each(p_patch) loop
   if k not in ('cliente','banco') or jsonb_typeof(v) not in ('string','null') or char_length(coalesce(v#>>'{}',''))>250 then raise exception 'Campo de cadastro inválido.'; end if;
  end loop;
  if old_record is distinct from p_expected then raise exception 'Cadastro alterado por outro usuário; atualize antes de editar.'; end if;
  new_record:=old_record||p_patch;
  if nullif(trim(new_record->>'cliente'),'') is null then raise exception 'Nome obrigatório.'; end if;
  update public.clientes_operacao set cliente=trim(new_record->>'cliente'),banco=nullif(trim(new_record->>'banco'),''),updated_at=now() where id=c.id and empresa_id=v_empresa;
 else
  if p_ordem is null or p_ordem<1 or p_ordem>2147483647 or length(p_aba)>120 then raise exception 'Identificador de histórico inválido.'; end if;
  path:=array['historico_planilha',p_aba,(p_ordem-1)::text];
  old_record:=c.dados#>path;
  if old_record is null or jsonb_typeof(old_record)<>'object' then raise exception 'Registro histórico não localizado.'; end if;
  if old_record is distinct from p_expected then raise exception 'Registro alterado por outro usuário; atualize antes de editar.'; end if;
  for k,v in select * from jsonb_each(p_patch) loop
   if k in ('linha','id_origem') or (not (old_record ? k) and k not in ('data','produto','consultor','bruto','liquido','valor','forma','origem')) then raise exception 'Campo de origem protegido ou inválido.'; end if;
   if k in ('bruto','liquido','valor') and jsonb_typeof(v) not in ('number','null') then raise exception 'Valor monetário inválido.'; end if;
   if k in ('data','produto','consultor','forma','origem') and jsonb_typeof(v) not in ('string','null') then raise exception 'Campo de venda inválido.'; end if;
  end loop;
  new_record:=old_record||p_patch;
  update public.clientes_operacao set dados=jsonb_set(c.dados,path,new_record,false),updated_at=now() where id=c.id and empresa_id=v_empresa;
 end if;
 insert into public.infinitum_historico_edicoes_v1(empresa_id,cliente_operacao_id,aba,ordem,anterior,novo,motivo,criado_por)
 values(v_empresa,c.id,p_aba,p_ordem,old_record,new_record,trim(p_motivo),v_user) returning id into v_id;
 return jsonb_build_object('ok',true,'edicao_id',v_id);
end $$;
revoke all on function infinitum_private.editar_historico(uuid,text,bigint,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function infinitum_private.editar_historico(uuid,text,bigint,jsonb,jsonb,text) to authenticated;
create function public.infinitum_editar_historico(p_cliente uuid,p_aba text,p_ordem bigint,p_expected jsonb,p_patch jsonb,p_motivo text) returns jsonb language sql security invoker set search_path='' as $$select infinitum_private.editar_historico(p_cliente,p_aba,p_ordem,p_expected,p_patch,p_motivo)$$;
revoke all on function public.infinitum_editar_historico(uuid,text,bigint,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.infinitum_editar_historico(uuid,text,bigint,jsonb,jsonb,text) to authenticated;
