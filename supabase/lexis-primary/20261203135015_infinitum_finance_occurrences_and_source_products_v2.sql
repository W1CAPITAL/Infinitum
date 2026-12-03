-- Separate supplemental source classifications and financial occurrences.
create table public.infinitum_vendas_origem_v2 (
 empresa_id uuid not null references public.empresas(id),
 aba_origem text not null,
 linha_origem integer not null,
 produto_origem text not null,
 classificacao text not null,
 pagamento_origem text,
 primary key(empresa_id,aba_origem,linha_origem)
);
alter table public.infinitum_vendas_origem_v2 enable row level security;
revoke all on public.infinitum_vendas_origem_v2 from public,anon,authenticated;
grant select on public.infinitum_vendas_origem_v2 to authenticated;
grant all on public.infinitum_vendas_origem_v2 to service_role;
create policy vendas_origem_empresa_read on public.infinitum_vendas_origem_v2 for select to authenticated using ((select auth.uid()) is not null and empresa_id=(select public.get_user_empresa_id()));
create view public.infinitum_vendas_enriquecidas_v2 with (security_invoker=true) as
select v.cliente_operacao_id,v.empresa_id,v.cliente,v.chave_cliente,v.aba_origem,v.linha_origem,v.ordem_origem,v.data_origem,v.consultor,
 coalesce(nullif(trim(v.produto),''),o.produto_origem) as produto,
 v.forma_pagamento_informada,v.origem_venda,v.valor_bruto_informado,v.valor_liquido_informado,v.valor_historico_informado,v.registro_origem,v.updated_at,
 v.produto as produto_original,case when nullif(trim(v.produto),'') is not null then 'produto_informado' else o.classificacao end as classificacao_produto,o.pagamento_origem
 from public.infinitum_vendas_importadas_v1 v
 left join public.infinitum_vendas_origem_v2 o on o.empresa_id=v.empresa_id and o.aba_origem=v.aba_origem and o.linha_origem=v.linha_origem;
revoke all on public.infinitum_vendas_enriquecidas_v2 from public,anon,authenticated;
grant select on public.infinitum_vendas_enriquecidas_v2 to authenticated,service_role;
create view public.infinitum_status_financeiro_v2 with (security_invoker=true) as
select cliente_operacao_id,empresa_id,cliente,aba_origem,ordem_origem,registro_origem->>'situacao_na_planilha' as situacao,registro_origem->>'data' as data,registro_origem->>'consultor' as consultor
 from public.infinitum_historico_clientes_v1
 where aba_origem in ('JURÍDICO - 20232025','JURÍDICO - 2026') and nullif(trim(registro_origem->>'situacao_na_planilha'),'') is not null;
revoke all on public.infinitum_status_financeiro_v2 from public,anon,authenticated;
grant select on public.infinitum_status_financeiro_v2 to authenticated,service_role;
create table public.infinitum_ocorrencias_financeiras_v1 (
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 cliente text not null check(char_length(trim(cliente)) between 1 and 500),
 tipo text not null check(tipo in ('chargeback','cashback','distrato','estorno')),
 valor numeric(16,2) check(valor>=0),
 produto text,consultor text,forma text,
 data_venda date,data_evento date,
 revertido boolean,
 observacao text,
 origem text not null default 'manual',
 linha_origem integer,
 original jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(empresa_id,origem,linha_origem)
);
alter table public.infinitum_ocorrencias_financeiras_v1 enable row level security;
create index infinitum_ocorrencias_empresa_idx on public.infinitum_ocorrencias_financeiras_v1(empresa_id,data_evento,id);
revoke all on public.infinitum_ocorrencias_financeiras_v1 from public,anon,authenticated;
grant select on public.infinitum_ocorrencias_financeiras_v1 to authenticated;
grant insert (empresa_id,cliente,tipo,valor,produto,consultor,forma,data_venda,data_evento,revertido,observacao) on public.infinitum_ocorrencias_financeiras_v1 to authenticated;
grant update (cliente,tipo,valor,produto,consultor,forma,data_venda,data_evento,revertido,observacao) on public.infinitum_ocorrencias_financeiras_v1 to authenticated;
grant all on public.infinitum_ocorrencias_financeiras_v1 to service_role;
create policy ocorrencias_empresa_read on public.infinitum_ocorrencias_financeiras_v1 for select to authenticated using ((select auth.uid()) is not null and empresa_id=(select public.get_user_empresa_id()));
create policy ocorrencias_empresa_insert on public.infinitum_ocorrencias_financeiras_v1 for insert to authenticated with check (
 (select auth.uid()) is not null and (select auth.jwt()->>'client_id') is null and empresa_id=(select public.get_user_empresa_id()) and
 exists(select 1 from public.usuarios u where u.auth_user_id=(select auth.uid()) and u.empresa_id=infinitum_ocorrencias_financeiras_v1.empresa_id and (lower(trim(coalesce(u.role,''))) in ('admin','administrador','superadmin','super admin') or lower(trim(coalesce(u.cargo,''))) in ('admin','administrador','superadmin','super admin')))
);
create policy ocorrencias_empresa_update on public.infinitum_ocorrencias_financeiras_v1 for update to authenticated using (
 (select auth.uid()) is not null and (select auth.jwt()->>'client_id') is null and empresa_id=(select public.get_user_empresa_id()) and
 exists(select 1 from public.usuarios u where u.auth_user_id=(select auth.uid()) and u.empresa_id=infinitum_ocorrencias_financeiras_v1.empresa_id and (lower(trim(coalesce(u.role,''))) in ('admin','administrador','superadmin','super admin') or lower(trim(coalesce(u.cargo,''))) in ('admin','administrador','superadmin','super admin')))
) with check (
 (select auth.uid()) is not null and (select auth.jwt()->>'client_id') is null and empresa_id=(select public.get_user_empresa_id()) and
 exists(select 1 from public.usuarios u where u.auth_user_id=(select auth.uid()) and u.empresa_id=infinitum_ocorrencias_financeiras_v1.empresa_id and (lower(trim(coalesce(u.role,''))) in ('admin','administrador','superadmin','super admin') or lower(trim(coalesce(u.cargo,''))) in ('admin','administrador','superadmin','super admin')))
);
comment on table public.infinitum_ocorrencias_financeiras_v1 is 'Ocorrências declaradas na fonte; valores contestados não significam perdas definitivas. Reversão nula = não informada. Dados originais de importação preservados.';
;