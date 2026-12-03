alter table public.infinitum_vendas_origem_v2 add column valor_inicial_origem numeric, add column valor_final_origem numeric, add column forma_origem text, add column conferido_em timestamptz;
create view public.infinitum_vendas_enriquecidas_v3 with (security_invoker=true) as
select v.cliente_operacao_id,v.empresa_id,v.cliente,v.chave_cliente,v.aba_origem,v.linha_origem,v.ordem_origem,v.data_origem,v.consultor,v.produto,
coalesce(nullif(trim(v.forma_pagamento_informada),''),o.forma_origem) as forma_pagamento_informada,v.origem_venda,
v.valor_bruto_informado,v.valor_liquido_informado,v.valor_historico_informado,v.registro_origem,v.updated_at,v.produto_original,v.classificacao_produto,v.pagamento_origem,
case when v.aba_origem in ('2023','2024') then coalesce(v.valor_bruto_informado,o.valor_inicial_origem) end as valor_inicial_origem,
case when v.aba_origem in ('2023','2024') then coalesce(v.valor_historico_informado,o.valor_final_origem) end as valor_final_origem,o.conferido_em
from public.infinitum_vendas_enriquecidas_v2 v left join public.infinitum_vendas_origem_v2 o on o.empresa_id=v.empresa_id and o.aba_origem=v.aba_origem and o.linha_origem=v.linha_origem;
revoke all on public.infinitum_vendas_enriquecidas_v3 from public,anon,authenticated;
grant select on public.infinitum_vendas_enriquecidas_v3 to authenticated,service_role;
create table public.infinitum_complementos_cliente_v1 (
 id uuid primary key default gen_random_uuid(),empresa_id uuid not null references public.empresas(id),cliente_operacao_id uuid references public.clientes_operacao(id),cliente text not null,
 aba_origem text not null,linha_origem integer not null,tipo text not null check(tipo in ('administrativo','seguro','cobranca','laudo')),data date,valor numeric,protocolo text,banco text,status text,detalhe text,telefone text,consultor text,produto text,
 unique(empresa_id,aba_origem,linha_origem)
);
alter table public.infinitum_complementos_cliente_v1 enable row level security;
revoke all on public.infinitum_complementos_cliente_v1 from public,anon,authenticated;
grant select on public.infinitum_complementos_cliente_v1 to authenticated;
grant all on public.infinitum_complementos_cliente_v1 to service_role;
create policy complementos_empresa_select on public.infinitum_complementos_cliente_v1 for select to authenticated using ((select auth.uid()) is not null and empresa_id=(select public.get_user_empresa_id()));
create index complementos_cliente_idx on public.infinitum_complementos_cliente_v1(empresa_id,cliente_operacao_id);
create table public.infinitum_vinculos_identidade_v1 (
 id uuid primary key default gen_random_uuid(),empresa_id uuid not null references public.empresas(id),principal_id uuid not null references public.clientes_operacao(id),alias_id uuid not null references public.clientes_operacao(id),evidencia text not null check(char_length(trim(evidencia)) between 8 and 2000),created_at timestamptz not null default now(),
 check(principal_id<>alias_id),unique(empresa_id,alias_id)
);
alter table public.infinitum_vinculos_identidade_v1 enable row level security;
revoke all on public.infinitum_vinculos_identidade_v1 from public,anon,authenticated;
grant select on public.infinitum_vinculos_identidade_v1 to authenticated;
grant all on public.infinitum_vinculos_identidade_v1 to service_role;
create policy vinculos_empresa_select on public.infinitum_vinculos_identidade_v1 for select to authenticated using ((select auth.uid()) is not null and empresa_id=(select public.get_user_empresa_id()));
comment on table public.infinitum_vinculos_identidade_v1 is 'Vínculos operacionais baseados em fontes documentadas; preservam os cadastros e não equivalem a validação de CPF.';
;