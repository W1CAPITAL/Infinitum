
-- Isolated source snapshots; no operational/financial records are inferred or overwritten.
create table if not exists public.infinitum_planilha_lotes (
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
 arquivo text not null check (char_length(arquivo) between 1 and 250),
 manifesto jsonb not null check (jsonb_typeof(manifesto)='object'),
 total_linhas integer not null check(total_linhas between 1 and 150000),
 criado_por uuid not null default auth.uid(),
 criado_em timestamptz not null default now(),
 unique(empresa_id,sha256), unique(id,empresa_id)
);
create table if not exists public.infinitum_planilha_linhas (
 id bigint generated always as identity primary key,
 lote_id uuid not null,
 empresa_id uuid not null,
 aba text not null check (char_length(aba) between 1 and 120),
 linha integer not null check(linha between 1 and 1048576),
 celulas jsonb not null check(jsonb_typeof(celulas)='array' and octet_length(celulas::text)<=250000),
 busca text generated always as (lower(celulas::text)) stored,
 foreign key(lote_id,empresa_id) references public.infinitum_planilha_lotes(id,empresa_id),
 unique(lote_id,aba,linha)
);
alter table public.infinitum_planilha_lotes enable row level security;
alter table public.infinitum_planilha_linhas enable row level security;
create policy infinitum_lotes_select on public.infinitum_planilha_lotes for select to authenticated using (auth.uid() is not null and empresa_id=(select public.get_user_empresa_id()));
create policy infinitum_lotes_insert on public.infinitum_planilha_lotes for insert to authenticated with check (auth.uid()=criado_por and empresa_id=(select public.get_user_empresa_id()) and (select auth.jwt()->>'client_id') is null);
create policy infinitum_linhas_select on public.infinitum_planilha_linhas for select to authenticated using (auth.uid() is not null and empresa_id=(select public.get_user_empresa_id()));
create policy infinitum_linhas_insert on public.infinitum_planilha_linhas for insert to authenticated with check (empresa_id=(select public.get_user_empresa_id()) and (select auth.jwt()->>'client_id') is null and exists(select 1 from public.infinitum_planilha_lotes l where l.id=lote_id and l.empresa_id=infinitum_planilha_linhas.empresa_id and l.criado_por=auth.uid() and l.manifesto ? aba));
revoke all on public.infinitum_planilha_lotes, public.infinitum_planilha_linhas from public, anon, authenticated;
grant select,insert on public.infinitum_planilha_lotes, public.infinitum_planilha_linhas to authenticated;
grant usage,select on sequence public.infinitum_planilha_linhas_id_seq to authenticated;
grant all on public.infinitum_planilha_lotes, public.infinitum_planilha_linhas to service_role;
create view public.infinitum_planilha_lotes_status with (security_invoker=true) as
select l.*,coalesce(a.total,0)::integer as linhas_importadas,
 coalesce(a.contagens,'{}'::jsonb) as contagens,
 (coalesce(a.total,0)=l.total_linhas and not exists(
   select 1 from jsonb_each(l.manifesto) m where coalesce(a.contagens->>m.key,'0') is distinct from m.value->>'linhas'
 )) as completo
from public.infinitum_planilha_lotes l
left join lateral (
 select sum(s.n) as total,jsonb_object_agg(s.aba,s.n) as contagens
 from (select r.aba,count(*) as n from public.infinitum_planilha_linhas r where r.lote_id=l.id and r.empresa_id=l.empresa_id group by r.aba) s
) a on true;
revoke all on public.infinitum_planilha_lotes_status from public,anon,authenticated;
grant select on public.infinitum_planilha_lotes_status to authenticated,service_role;
comment on table public.infinitum_planilha_linhas is 'Retrato imutavel das celulas importadas, separado da carteira operacional; nao e comprovante de pagamento.';
-- CNJ corrections are atomic and audited. If prior court evidence could be reassigned,
-- register a review rather than silently relabeling the old evidence.
create table public.infinitum_cnj_revisoes (
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 processo_id bigint not null references public.processos(id),
 cnj_anterior text, cnj_novo text not null,
 motivo text not null, situacao text not null check(situacao in ('aplicado','pendente_revisao')),
 solicitado_por uuid not null, criado_em timestamptz not null default now()
);
alter table public.infinitum_cnj_revisoes enable row level security;
create policy infinitum_cnj_select on public.infinitum_cnj_revisoes for select to authenticated using(auth.uid() is not null and empresa_id=(select public.get_user_empresa_id()));
revoke all on public.infinitum_cnj_revisoes from public,anon,authenticated;
grant select on public.infinitum_cnj_revisoes to authenticated;
grant all on public.infinitum_cnj_revisoes to service_role;
create index infinitum_cnj_revisoes_empresa_processo on public.infinitum_cnj_revisoes(empresa_id,processo_id,criado_em desc);
create schema if not exists infinitum_private;
revoke all on schema infinitum_private from public,anon,authenticated;
grant usage on schema infinitum_private to authenticated;
create function infinitum_private.corrigir_cnj(p_processo_id bigint,p_cnj_anterior text,p_cnj_novo text,p_motivo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.processos%rowtype; v_user uuid:=auth.uid(); v_empresa uuid; v_old text; v_old_digits text; v_new text; v_fmt text; v_id uuid; v_review boolean;
begin
 if v_user is null or auth.jwt()->>'client_id' is not null then raise exception 'Sessao interativa autorizada obrigatoria.'; end if;
 select u.empresa_id into v_empresa from public.usuarios u where u.auth_user_id=v_user and u.empresa_id is not null;
 if v_empresa is null or (select count(*) from public.usuarios u where u.auth_user_id=v_user and u.empresa_id is not null)<>1 then raise exception 'Vinculo com empresa nao identificado.'; end if;
 if char_length(trim(coalesce(p_motivo,''))) not between 5 and 1000 then raise exception 'Informe o motivo da correcao (5 a 1000 caracteres).'; end if;
 if coalesce(p_cnj_novo,'') !~ '^[0-9.[:space:]-]+$' then raise exception 'Informe um numero CNJ valido.'; end if;
 v_new:=regexp_replace(p_cnj_novo,'[^0-9]','','g');
 if length(v_new)<>20 then raise exception 'Informe os 20 digitos do CNJ.'; end if;
 if mod((substr(v_new,1,7)||substr(v_new,10,11)||substr(v_new,8,2))::numeric,97)<>1 then raise exception 'Digitos verificadores do CNJ invalidos.'; end if;
 v_fmt:=substr(v_new,1,7)||'-'||substr(v_new,8,2)||'.'||substr(v_new,10,4)||'.'||substr(v_new,14,1)||'.'||substr(v_new,15,2)||'.'||substr(v_new,17,4);
 perform pg_advisory_xact_lock(hashtextextended(v_empresa::text||':'||v_new,0));
 select * into p from public.processos where id=p_processo_id and empresa_id=v_empresa for update;
 if not found then raise exception 'Processo nao encontrado na empresa.'; end if;
 if p.created_by is null or not exists(select 1 from public.usuarios u where u.empresa_id=v_empresa and (u.id=p.created_by or u.auth_user_id=p.created_by)) then raise exception 'Cadastro de origem exige revisao de permissao.'; end if;
 v_old:=coalesce(nullif(trim(p.protocolo_ref),''),nullif(trim(p.dados->>'protocolo'),''),nullif(trim(p.dados->>'numero_processo'),''),'');
 v_old_digits:=regexp_replace(v_old,'[^0-9]','','g');
 if v_old_digits is distinct from regexp_replace(coalesce(p_cnj_anterior,''),'[^0-9]','','g') then raise exception 'O numero foi alterado. Atualize a carteira antes de tentar novamente.'; end if;
 if exists(select 1 from public.processos q where q.empresa_id=v_empresa and q.id<>p.id and regexp_replace(coalesce(nullif(q.protocolo_ref,''),q.dados->>'protocolo',q.dados->>'numero_processo',''),'[^0-9]','','g')=v_new) then raise exception 'Ja existe um cadastro com esse CNJ na empresa.'; end if;
 if v_old_digits=v_new and p.protocolo_ref=v_fmt and p.dados->>'protocolo'=v_fmt then return jsonb_build_object('ok',true,'situacao','sem_alteracao','cnj',v_fmt); end if;
 v_review:=v_old_digits<>v_new and (
  nullif(p.datajud_ultimo_nome,'') is not null or p.datajud_ultimo_movimento is not null or nullif(p.djen_ultimo_resumo,'') is not null or p.djen_count>0
  or coalesce(p.datajud_encerrado_tribunal,false) or coalesce(p.is_procedente,false) or coalesce(p.em_cumprimento_sentenca,false)
  or p.data_transito_julgado is not null or p.proximo_prazo is not null or p.ultima_movimentacao is not null
  or exists(select 1 from public.audiencias_monitoradas a where a.empresa_id=v_empresa and a.processo_id=p.id)
  or exists(select 1 from public.hermes_portfolio_scans h where h.empresa_id=v_empresa and h.processo_id=p.id and (h.last_datajud_movement_at is not null or h.last_djen_publication_at is not null or h.last_court_movement_at is not null or coalesce(h.events,'[]'::jsonb)<>'[]'::jsonb))
  or exists(select 1 from public.hermes_tribunal_public_movements h where h.empresa_id=v_empresa and h.processo_id=p.id)
  or exists(select 1 from public.wa_movement_dispatches w where w.empresa_id=v_empresa and w.processo_id=p.id and w.status not in ('failed','cancelled'))
  or exists(select 1 from public.wa_closure_review_queue w where w.empresa_id=v_empresa and w.processo_id=p.id)
  or exists(select 1 from public.wa_portfolio_scan_queue w where w.empresa_id=v_empresa and w.processo_id=p.id and w.status not in ('verified','partial','unavailable','invalid'))
 );
 if v_review then
  select id into v_id from public.infinitum_cnj_revisoes where empresa_id=v_empresa and processo_id=p.id and cnj_anterior=v_old and cnj_novo=v_fmt and situacao='pendente_revisao' order by criado_em desc limit 1;
  if v_id is null then insert into public.infinitum_cnj_revisoes(empresa_id,processo_id,cnj_anterior,cnj_novo,motivo,situacao,solicitado_por) values(v_empresa,p.id,v_old,v_fmt,trim(p_motivo),'pendente_revisao',v_user) returning id into v_id; end if;
  return jsonb_build_object('ok',true,'situacao','pendente_revisao','id',v_id,'cnj',v_fmt);
 end if;
 update public.processos set protocolo_ref=v_fmt,
   dados=jsonb_set(jsonb_set(case when jsonb_typeof(dados)='object' then dados else '{}'::jsonb end,'{protocolo}',to_jsonb(v_fmt),true),'{numero_processo}',to_jsonb(v_fmt),true),
   updated_at=now() where id=p.id and empresa_id=v_empresa;
 insert into public.infinitum_cnj_revisoes(empresa_id,processo_id,cnj_anterior,cnj_novo,motivo,situacao,solicitado_por) values(v_empresa,p.id,v_old,v_fmt,trim(p_motivo),'aplicado',v_user) returning id into v_id;
 return jsonb_build_object('ok',true,'situacao','aplicado','id',v_id,'cnj',v_fmt);
end $$;
revoke all on function infinitum_private.corrigir_cnj(bigint,text,text,text) from public,anon,authenticated;
grant execute on function infinitum_private.corrigir_cnj(bigint,text,text,text) to authenticated;
create function public.infinitum_corrigir_cnj(p_processo_id bigint,p_cnj_anterior text,p_cnj_novo text,p_motivo text)
returns jsonb language sql security invoker set search_path='' as $$select infinitum_private.corrigir_cnj(p_processo_id,p_cnj_anterior,p_cnj_novo,p_motivo)$$;
revoke all on function public.infinitum_corrigir_cnj(bigint,text,text,text) from public,anon,authenticated;
grant execute on function public.infinitum_corrigir_cnj(bigint,text,text,text) to authenticated;
