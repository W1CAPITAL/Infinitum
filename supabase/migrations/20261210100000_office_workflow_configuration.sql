-- Fluxos configuráveis, etapas dinâmicas e vínculo seguro com a Ficha 360°.
-- Mantém cartões existentes e preserva seus nomes de etapa.

alter table public.office_workflow_cards
 add column if not exists empresa_id uuid,
 add column if not exists flow_id uuid,
 add column if not exists stage_id uuid,
 add column if not exists cliente_operacao_id uuid,
 add column if not exists cliente_nome_snapshot text;

alter table public.office_workflow_cards
 alter column empresa_id set default public.get_user_empresa_id();

-- Recupera o tenant de cartões legados quando a tabela de usuários já possui o vínculo.
do $$
begin
 if to_regclass('public.usuarios') is not null then
  update public.office_workflow_cards c
     set empresa_id=u.empresa_id
    from public.usuarios u
   where c.empresa_id is null
     and u.auth_user_id=c.owner_id
     and u.empresa_id is not null;
 end if;
end $$;

-- Etapas passam a ser dados. Remove somente a antiga restrição fechada de cinco valores.
do $$
declare item record;
begin
 for item in
  select conname
    from pg_constraint
   where conrelid='public.office_workflow_cards'::regclass
     and contype='c'
     and pg_get_constraintdef(oid) ilike '%stage%'
 loop
  execute format('alter table public.office_workflow_cards drop constraint %I',item.conname);
 end loop;
end $$;

create table if not exists public.office_workflow_flows(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null default public.get_user_empresa_id(),
 owner_id uuid references auth.users(id) on delete set null default auth.uid(),
 name text not null check(length(btrim(name)) between 2 and 100),
 description text not null default '' check(length(description)<=1200),
 sort_order integer not null default 0,
 is_default boolean not null default false,
 is_archived boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists office_workflow_flows_tenant_order_idx
 on public.office_workflow_flows(empresa_id,is_archived,sort_order,created_at);
create unique index if not exists office_workflow_flows_default_tenant_idx
 on public.office_workflow_flows(empresa_id) where is_default and not is_archived;

create table if not exists public.office_workflow_stages(
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null default public.get_user_empresa_id(),
 flow_id uuid not null references public.office_workflow_flows(id) on delete cascade,
 stage_key text not null check(stage_key ~ '^[a-z0-9_]{1,60}$'),
 name text not null check(length(btrim(name)) between 2 and 80),
 hint text not null default '' check(length(hint)<=180),
 sort_order integer not null default 0,
 color text not null default '#788493' check(color ~ '^#[0-9A-Fa-f]{6}$'),
 is_terminal boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint office_workflow_stages_flow_key_unique unique(flow_id,stage_key),
 constraint office_workflow_stages_flow_id_unique unique(flow_id,id)
);
create index if not exists office_workflow_stages_tenant_order_idx
 on public.office_workflow_stages(empresa_id,flow_id,sort_order);

do $$
begin
 if not exists(select 1 from pg_constraint where conname='office_workflow_cards_flow_fk') then
  alter table public.office_workflow_cards
   add constraint office_workflow_cards_flow_fk
   foreign key(flow_id) references public.office_workflow_flows(id) on delete restrict;
 end if;
 if not exists(select 1 from pg_constraint where conname='office_workflow_cards_stage_fk') then
  alter table public.office_workflow_cards
   add constraint office_workflow_cards_stage_fk
   foreign key(flow_id,stage_id) references public.office_workflow_stages(flow_id,id) on delete restrict;
 end if;
 if not exists(select 1 from pg_constraint where conname='office_workflow_cards_client_fk') then
  alter table public.office_workflow_cards
   add constraint office_workflow_cards_client_fk
   foreign key(cliente_operacao_id) references public.clientes_operacao(id) on delete set null;
 end if;
end $$;

create index if not exists office_workflow_cards_flow_stage_idx
 on public.office_workflow_cards(empresa_id,flow_id,stage_id,updated_at desc);
create index if not exists office_workflow_cards_client_idx
 on public.office_workflow_cards(cliente_operacao_id,updated_at desc)
 where cliente_operacao_id is not null;

-- Cria um fluxo padrão por tenant que já possui cartões.
insert into public.office_workflow_flows(empresa_id,name,description,sort_order,is_default,owner_id)
select distinct c.empresa_id,'Fluxos e procedimentos',
 'Fluxo principal do escritório. As etapas podem ser renomeadas, reordenadas e ampliadas.',0,true,null::uuid
from public.office_workflow_cards c
where c.empresa_id is not null
  and not exists(
   select 1 from public.office_workflow_flows f
   where f.empresa_id=c.empresa_id and f.is_default and not f.is_archived
  );

-- Também provisiona um fluxo inicial para empresas CRM que ainda não tinham cartões no quadro.
insert into public.office_workflow_flows(empresa_id,name,description,sort_order,is_default,owner_id)
select distinct c.empresa_id,'Fluxos e procedimentos',
 'Fluxo principal do escritório. As etapas podem ser renomeadas, reordenadas e ampliadas.',0,true,null::uuid
from public.clientes_operacao c
where c.empresa_id is not null
  and not exists(
   select 1 from public.office_workflow_flows f
   where f.empresa_id=c.empresa_id and f.is_default and not f.is_archived
  );

-- As cinco etapas iniciais continuam disponíveis, mas não limitam novos fluxos.
insert into public.office_workflow_stages(empresa_id,flow_id,stage_key,name,hint,sort_order,color,is_terminal)
select f.empresa_id,f.id,s.stage_key,s.name,s.hint,s.sort_order,s.color,s.is_terminal
from public.office_workflow_flows f
cross join (values
 ('entrada','Entrada','Novas demandas',10,'#E35D6A',false),
 ('triagem','Triagem','Conferência inicial',20,'#18A8BC',false),
 ('producao','Produção','Trabalho jurídico',30,'#3977E8',false),
 ('revisao','Revisão','Aprovação humana',40,'#788493',false),
 ('concluido','Concluído','Atividade encerrada',50,'#78B82A',true)
) as s(stage_key,name,hint,sort_order,color,is_terminal)
where f.is_default and not exists(
 select 1 from public.office_workflow_stages old
 where old.flow_id=f.id and old.stage_key=s.stage_key
);

-- Etapas antigas fora da lista inicial são preservadas, em vez de sumirem do quadro.
with source_stages as(
 select c.empresa_id,
  coalesce(nullif(left(lower(regexp_replace(trim(coalesce(nullif(trim(c.stage),''),'entrada')),'[^a-zA-Z0-9]+','_','g')),60),''),'etapa') as stage_key,
  min(trim(coalesce(nullif(trim(c.stage),''),'entrada'))) as display_name
 from public.office_workflow_cards c
 where c.empresa_id is not null
 group by c.empresa_id,coalesce(nullif(left(lower(regexp_replace(trim(coalesce(nullif(trim(c.stage),''),'entrada')),'[^a-zA-Z0-9]+','_','g')),60),''),'etapa')
), numbered as(
 select *,row_number() over(partition by empresa_id order by stage_key) as position
 from source_stages
)
insert into public.office_workflow_stages(empresa_id,flow_id,stage_key,name,hint,sort_order,color,is_terminal)
select f.empresa_id,f.id,n.stage_key,
 case n.stage_key when 'analise' then 'Análise' when 'execucao' then 'Execução' else left(initcap(replace(n.display_name,'_',' ')),80) end,
 'Etapa preservada do fluxo anterior.',
 60+(n.position*10),'#788493',false
from numbered n
join public.office_workflow_flows f on f.empresa_id=n.empresa_id and f.is_default and not f.is_archived
where not exists(select 1 from public.office_workflow_stages s where s.flow_id=f.id and s.stage_key=n.stage_key);

-- Migra todos os cartões existentes para o fluxo padrão do respectivo tenant.
update public.office_workflow_cards c
 set flow_id=f.id,
     stage_id=s.id,
     stage=s.stage_key,
     updated_at=coalesce(c.updated_at,now())
from public.office_workflow_flows f
join public.office_workflow_stages s on s.flow_id=f.id
where f.empresa_id=c.empresa_id
  and f.is_default and not f.is_archived
  and s.stage_key=coalesce(nullif(left(lower(regexp_replace(trim(coalesce(nullif(trim(c.stage),''),'entrada')),'[^a-zA-Z0-9]+','_','g')),60),''),'etapa')
  and (c.flow_id is null or c.stage_id is null);

alter table public.office_workflow_flows enable row level security;
alter table public.office_workflow_stages enable row level security;
revoke all on public.office_workflow_flows from public,anon,authenticated;
revoke all on public.office_workflow_stages from public,anon,authenticated;
grant select,insert,update,delete on public.office_workflow_flows to authenticated;
grant select,insert,update,delete on public.office_workflow_stages to authenticated;

drop policy if exists office_workflow_flows_read on public.office_workflow_flows;
create policy office_workflow_flows_read on public.office_workflow_flows
 for select to authenticated using(empresa_id=public.get_user_empresa_id() or public.is_superadmin());
drop policy if exists office_workflow_flows_insert on public.office_workflow_flows;
create policy office_workflow_flows_insert on public.office_workflow_flows
 for insert to authenticated with check((empresa_id=public.get_user_empresa_id() or public.is_superadmin()) and (owner_id is null or owner_id=(select auth.uid())));
drop policy if exists office_workflow_flows_update on public.office_workflow_flows;
create policy office_workflow_flows_update on public.office_workflow_flows
 for update to authenticated using(empresa_id=public.get_user_empresa_id() or public.is_superadmin())
 with check(empresa_id=public.get_user_empresa_id() or public.is_superadmin());
drop policy if exists office_workflow_flows_delete on public.office_workflow_flows;
create policy office_workflow_flows_delete on public.office_workflow_flows
 for delete to authenticated using(public.is_superadmin() or (empresa_id=public.get_user_empresa_id() and owner_id=(select auth.uid())));

drop policy if exists office_workflow_stages_read on public.office_workflow_stages;
create policy office_workflow_stages_read on public.office_workflow_stages
 for select to authenticated using(empresa_id=public.get_user_empresa_id() or public.is_superadmin());
drop policy if exists office_workflow_stages_insert on public.office_workflow_stages;
create policy office_workflow_stages_insert on public.office_workflow_stages
 for insert to authenticated with check(
  (empresa_id=public.get_user_empresa_id() or public.is_superadmin())
  and exists(select 1 from public.office_workflow_flows f where f.id=flow_id and f.empresa_id=public.office_workflow_stages.empresa_id)
 );
drop policy if exists office_workflow_stages_update on public.office_workflow_stages;
create policy office_workflow_stages_update on public.office_workflow_stages
 for update to authenticated using(empresa_id=public.get_user_empresa_id() or public.is_superadmin())
 with check(
  (empresa_id=public.get_user_empresa_id() or public.is_superadmin())
  and exists(select 1 from public.office_workflow_flows f where f.id=flow_id and f.empresa_id=empresa_id)
 );
drop policy if exists office_workflow_stages_delete on public.office_workflow_stages;
create policy office_workflow_stages_delete on public.office_workflow_stages
 for delete to authenticated using(empresa_id=public.get_user_empresa_id() or public.is_superadmin());

-- O superadmin pode consultar cartões de um cliente ao abrir a Ficha 360°.
drop policy if exists office_workflow_cards_superadmin_read on public.office_workflow_cards;
create policy office_workflow_cards_superadmin_read on public.office_workflow_cards
 for select to authenticated using(public.is_superadmin());

-- Restrições adicionais impedem associar um cartão a um fluxo/etapa de outro tenant.
drop policy if exists office_workflow_cards_flow_guard on public.office_workflow_cards;
create policy office_workflow_cards_flow_guard on public.office_workflow_cards
 as restrictive for insert to authenticated with check(
  (flow_id is null and stage_id is null)
  or exists(
   select 1 from public.office_workflow_flows f
   join public.office_workflow_stages s on s.flow_id=f.id
   where f.id=office_workflow_cards.flow_id
     and s.id=office_workflow_cards.stage_id
     and f.empresa_id=office_workflow_cards.empresa_id
  )
 );
drop policy if exists office_workflow_cards_flow_update_guard on public.office_workflow_cards;
create policy office_workflow_cards_flow_update_guard on public.office_workflow_cards
 as restrictive for update to authenticated using(true) with check(
  (flow_id is null and stage_id is null)
  or exists(
   select 1 from public.office_workflow_flows f
   join public.office_workflow_stages s on s.flow_id=f.id
   where f.id=office_workflow_cards.flow_id
     and s.id=office_workflow_cards.stage_id
     and f.empresa_id=office_workflow_cards.empresa_id
  )
 );
drop policy if exists office_workflow_cards_client_insert_guard on public.office_workflow_cards;
create policy office_workflow_cards_client_insert_guard on public.office_workflow_cards
 as restrictive for insert to authenticated with check(
  cliente_operacao_id is null or exists(
   select 1 from public.clientes_operacao c
   where c.id=office_workflow_cards.cliente_operacao_id
     and (c.empresa_id=office_workflow_cards.empresa_id or public.is_superadmin())
  )
 );
drop policy if exists office_workflow_cards_client_update_guard on public.office_workflow_cards;
create policy office_workflow_cards_client_update_guard on public.office_workflow_cards
 as restrictive for update to authenticated using(true) with check(
  cliente_operacao_id is null or exists(
   select 1 from public.clientes_operacao c
   where c.id=office_workflow_cards.cliente_operacao_id
     and (c.empresa_id=office_workflow_cards.empresa_id or public.is_superadmin())
  )
 );

comment on table public.office_workflow_flows is 'Tipos de fluxo de procedimentos configuráveis por empresa.';
comment on table public.office_workflow_stages is 'Etapas personalizáveis de cada fluxo, com ordenação e identidade estável.';
comment on column public.office_workflow_cards.cliente_operacao_id is 'Vínculo explícito com a Ficha 360°; não associa clientes automaticamente por nome.';
comment on column public.office_workflow_cards.cliente_nome_snapshot is 'Nome apresentado no cartão no momento do vínculo; o UUID é a referência principal.';

notify pgrst,'reload schema';
