CREATE OR REPLACE FUNCTION public.lexis_atendimentos_periodo(p_empresa uuid, p_periodo text DEFAULT 'esta_semana'::text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH intervalo AS (
 SELECT CASE WHEN p_periodo='semana_passada' THEN (date_trunc('week',now() AT TIME ZONE 'America/Sao_Paulo')::date-7)
   WHEN p_periodo='mes' THEN date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo')::date
   ELSE date_trunc('week',now() AT TIME ZONE 'America/Sao_Paulo')::date END AS inicio,
 CASE WHEN p_periodo='semana_passada' THEN date_trunc('week',now() AT TIME ZONE 'America/Sao_Paulo')::date-1
   WHEN p_periodo='mes' THEN (now() AT TIME ZONE 'America/Sao_Paulo')::date
   ELSE date_trunc('week',now() AT TIME ZONE 'America/Sao_Paulo')::date+6 END AS fim
),
eventos AS(
 SELECT l.auth_user_id,
 regexp_replace(coalesce(l.protocolo_ref,''),'[^0-9]','','g') AS cnj,
 (l.created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
 u.nome,
 (u.auth_user_id IS NOT NULL AND upper(btrim(coalesce(u.nome,''))) NOT IN
 ('W1 CONTROL','SISTEMA INTERNO','SUPERVISÃO','SUPERVISAO','GET')
 AND length(btrim(coalesce(u.nome,'')))>0) AS humano,
 l.action
 FROM public.auditoria_logs_app l
 LEFT JOIN public.usuarios u ON u.auth_user_id=l.auth_user_id AND u.empresa_id=l.empresa_id
 WHERE l.empresa_id=p_empresa
 AND l.created_at >= (SELECT inicio::timestamp AT TIME ZONE 'America/Sao_Paulo' FROM intervalo)
 AND l.created_at < (SELECT (fim+1)::timestamp AT TIME ZONE 'America/Sao_Paulo' FROM intervalo)
 AND (l.action='atendimento' OR (l.action='encerramento' AND l.detalhes ? 'event_id'))
 AND length(regexp_replace(coalesce(l.protocolo_ref,''),'[^0-9]','','g'))=20
),
humanos AS (SELECT * FROM eventos WHERE humano),
por_usuario AS(
 SELECT auth_user_id,max(nome) nome,count(*) eventos,count(DISTINCT cnj) processos,
 count(*) FILTER(WHERE action='atendimento') atendimento_eventos,
 count(DISTINCT cnj) FILTER(WHERE action='atendimento') atendimento_processos,
 count(*) FILTER(WHERE action='encerramento') encerramento_eventos,
 count(DISTINCT cnj) FILTER(WHERE action='encerramento') encerramento_processos
 FROM humanos GROUP BY auth_user_id HAVING count(DISTINCT cnj)>0
),
por_usuario_dia AS(
 SELECT auth_user_id,max(nome) nome,dia,count(DISTINCT cnj) processos,count(*) eventos,
 count(*) FILTER(WHERE action='encerramento') encerramentos
 FROM humanos GROUP BY auth_user_id,dia HAVING count(DISTINCT cnj)>0
),
por_dia AS(SELECT dia,count(DISTINCT cnj) atendimentos,
 count(DISTINCT cnj) FILTER(WHERE action='atendimento') processos_atendidos,
 count(*) FILTER(WHERE action='atendimento') eventos_atendimento,
 count(*) FILTER(WHERE action='encerramento') encerramentos
 FROM humanos GROUP BY dia)
SELECT jsonb_build_object(
 'periodo',CASE WHEN p_periodo IN('esta_semana','semana_passada','mes') THEN p_periodo ELSE 'esta_semana' END,
 'atualizadoEm',to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
 'hoje',to_char((now() AT TIME ZONE 'America/Sao_Paulo')::date,'YYYY-MM-DD'),
 'criterio','Um CNJ por executor por dia; atendimento/encerramento manual auditado. Edições, importações, testes e usuários técnicos não entram. Eventos repetidos separados.',
 'processos',(SELECT count(DISTINCT cnj) FROM humanos),
 'eventos',(SELECT count(*) FROM humanos),
 'atendimentosEventos',(SELECT count(*) FROM humanos WHERE action='atendimento'),
 'atendimentosProcessos',(SELECT count(DISTINCT cnj) FROM humanos WHERE action='atendimento'),
 'encerramentosEventos',(SELECT count(*) FROM humanos WHERE action='encerramento'),
 'encerramentosProcessos',(SELECT count(DISTINCT cnj) FROM humanos WHERE action='encerramento'),
 'tecnicoEventos',(SELECT count(*) FROM eventos WHERE NOT humano),
 'porUsuario',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',auth_user_id,'nome',nome,'processos',processos,'eventos',eventos,
   'atendimentosEventos',atendimento_eventos,'atendimentosProcessos',atendimento_processos,
   'encerramentosEventos',encerramento_eventos,'encerramentosProcessos',encerramento_processos)
   ORDER BY processos DESC,nome) FROM por_usuario),'[]'::jsonb),
 'porUsuarioDia',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'userId',auth_user_id,'nome',nome,'ymd',to_char(dia,'YYYY-MM-DD'),
   'processos',processos,'eventos',eventos,'encerramentos',encerramentos
 ) ORDER BY dia DESC,processos DESC,nome) FROM por_usuario_dia),'[]'::jsonb),
 'hojePorUsuario',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',auth_user_id,'nome',nome,'processos',processos,'eventos',eventos)
 ORDER BY processos DESC,nome) FROM por_usuario_dia WHERE dia=(now() AT TIME ZONE 'America/Sao_Paulo')::date),'[]'::jsonb),
 'dias',coalesce((SELECT jsonb_agg(jsonb_build_object('ymd',to_char(g.dia,'YYYY-MM-DD'),
  'day',(ARRAY['DOM','SEG','TER','QUA','QUI','SEX','SÁB'])[extract(dow from g.dia)::int+1],
  'atendimentos',coalesce(pd.atendimentos,0),'processosAtendidos',coalesce(pd.processos_atendidos,0),
  'eventosAtendimento',coalesce(pd.eventos_atendimento,0),'encerramentos',coalesce(pd.encerramentos,0)) ORDER BY g.dia)
  FROM intervalo i CROSS JOIN LATERAL generate_series(i.inicio::timestamp,i.fim::timestamp,interval '1 day') AS g(dia)
 LEFT JOIN por_dia pd ON pd.dia=g.dia::date),'[]'::jsonb)
) FROM intervalo;
$function$;
