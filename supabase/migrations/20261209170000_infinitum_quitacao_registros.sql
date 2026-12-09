create table if not exists public.infinitum_quitacao_registros_v1 (
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null,
 cliente_operacao_id uuid null references public.clientes_operacao(id) on delete set null,
 cliente text not null,
 cpf text null,
 telefone text null,
 source_file text not null,
 source_sheet text not null,
 source_row integer not null check (source_row > 0),
 record_type text not null check (record_type in ('kawan_tracking','legacy_tracking','sales_quit','quitados','irreversivel')),
 data_venda date null,
 data_quitacao date null,
 snapshot_at timestamptz null,
 valor_venda numeric null,
 valor_homologacao numeric null,
 valor_final numeric null,
 valor_devedor numeric null,
 valor_estimado numeric null,
 valor_atual numeric null,
 valor_real numeric null,
 financeira text null,
 consultor text null,
 homologacao text null,
 status_operacional text null,
 status_pagamento text null,
 status_detalhe text null,
 ultimo_contato date null,
 proximo_retorno date null,
 tempo_espera numeric null,
 atraso text null,
 forma_pagamento text null,
 desconto text null,
 negociador text null,
 observacoes text null,
 link_method text not null default 'sem_vinculo'
  check (link_method in ('cpf_exato','nome_exato','sem_vinculo')),
 payload jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 constraint infinitum_quitacao_source_unique unique (empresa_id,source_file,source_sheet,source_row)
);

create index if not exists infinitum_quitacao_client_date_idx
 on public.infinitum_quitacao_registros_v1 (empresa_id,cliente_operacao_id,data_venda desc);

create index if not exists infinitum_quitacao_source_idx
 on public.infinitum_quitacao_registros_v1 (empresa_id,source_sheet,source_row);

create index if not exists infinitum_quitacao_status_idx
 on public.infinitum_quitacao_registros_v1 (empresa_id,status_pagamento,status_operacional);

alter table public.infinitum_quitacao_registros_v1 enable row level security;

drop policy if exists infinitum_quitacao_select_company on public.infinitum_quitacao_registros_v1;
create policy infinitum_quitacao_select_company
 on public.infinitum_quitacao_registros_v1
 for select to authenticated
 using (auth.uid() is not null and empresa_id = public.get_user_empresa_id());

revoke all on public.infinitum_quitacao_registros_v1 from anon,authenticated;
grant select on public.infinitum_quitacao_registros_v1 to authenticated;

comment on table public.infinitum_quitacao_registros_v1 is
 'Registros históricos de quitação e acompanhamento importados das planilhas. Valores e status preservam a fonte e não equivalem a conciliação bancária.';
