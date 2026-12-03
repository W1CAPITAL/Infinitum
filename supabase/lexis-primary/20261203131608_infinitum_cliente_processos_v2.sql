-- Read-only identity associations. No source records or case evidence are rewritten.
-- An exact name match is a candidate, not proof of identity.
create view public.infinitum_cliente_processos_v2 with (security_invoker=true) as
with clients as (
 select c.id,c.empresa_id,c.cliente,
 trim(regexp_replace(translate(lower(coalesce(c.cliente,'')),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),'[^a-z0-9]+',' ','g')) as name_key,
 regexp_replace(coalesce(c.protocolo,''),'[^0-9]','','g') as cnj_key
 from public.clientes_operacao c
), names as (
 select empresa_id,name_key,count(*) as n,min(id::text)::uuid as client_id
 from clients where name_key like '% %' and name_key not in ('cliente nao identificado','nome nao informado','sem nome')
 and position('/' in coalesce(cliente,''))=0 group by empresa_id,name_key
), numbers as (
 select empresa_id,cnj_key,count(*) as n,min(id::text)::uuid as client_id
 from clients where length(cnj_key)=20 group by empresa_id,cnj_key
), processes as (
 select p.id,p.empresa_id,coalesce(nullif(trim(p.cliente),''),nullif(trim(p.dados->>'cliente'),'')) as cliente,
 p.cpf,p.email,p.telefone,p.protocolo_ref,p.tribunal,p.advogado,p.status_interno,p.status,p.produtos,p.proximo_retorno,p.proximo_prazo,p.ultimo_retorno,p.observacoes,
 trim(regexp_replace(translate(lower(coalesce(nullif(trim(p.cliente),''),p.dados->>'cliente','')),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn'),'[^a-z0-9]+',' ','g')) as name_key,
 regexp_replace(coalesce(nullif(trim(p.protocolo_ref),''),p.dados->>'protocolo',p.dados->>'numero_processo',''),'[^0-9]','','g') as cnj_key,
 regexp_replace(coalesce(p.cpf,''),'[^0-9]','','g') as doc_key
 from public.processos p
), docs as (
 select empresa_id,name_key,count(distinct doc_key) filter(where length(doc_key)=11 and doc_key !~ '^([0-9])\1{10}$') as n
 from processes group by empresa_id,name_key
), matches as (
 select p.*,case when cn.n=1 then cn.client_id end as cnj_client,
 case when nm.n=1 and coalesce(d.n,0)<=1 and position('/' in coalesce(p.cliente,''))=0 then nm.client_id end as name_client,
 (coalesce(nm.n,0)>1 or coalesce(d.n,0)>1 or coalesce(cn.n,0)>1) as ambiguous
 from processes p
 left join names nm on nm.empresa_id=p.empresa_id and nm.name_key=p.name_key
 left join numbers cn on cn.empresa_id=p.empresa_id and cn.cnj_key=p.cnj_key
 left join docs d on d.empresa_id=p.empresa_id and d.name_key=p.name_key
)
select id,empresa_id,cliente,cpf,email,telefone,protocolo_ref,tribunal,advogado,status_interno,status,produtos,proximo_retorno,proximo_prazo,ultimo_retorno,observacoes,
 case when cnj_client is not null and name_client is not null and cnj_client<>name_client then null else coalesce(cnj_client,name_client) end as cliente_operacao_id,
 case when cnj_client is not null and name_client is not null and cnj_client<>name_client then 'divergente'
 when cnj_client is not null then 'cnj_exato'
 when name_client is not null then 'nome_exato'
 when ambiguous then 'divergente'
 else 'sem_vinculo' end as vinculo
from matches;
revoke all on public.infinitum_cliente_processos_v2 from public,anon,authenticated;
grant select on public.infinitum_cliente_processos_v2 to authenticated,service_role;
comment on view public.infinitum_cliente_processos_v2 is 'Associacoes vivas da carteira a cadastros historicos, restritas por empresa e RLS. Nome exato indica candidato, nao identidade confirmada.';
