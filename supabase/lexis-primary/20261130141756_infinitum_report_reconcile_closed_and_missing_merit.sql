CREATE OR REPLACE FUNCTION public.lexis_merito_snapshot(p_empresa uuid, p_owner uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH owner_ids AS (
  SELECT id AS owner_id FROM public.usuarios
  WHERE empresa_id=p_empresa AND (id=p_owner OR auth_user_id=p_owner)
  UNION
  SELECT auth_user_id AS owner_id FROM public.usuarios
  WHERE empresa_id=p_empresa AND (id=p_owner OR auth_user_id=p_owner)
),
cats AS (
  SELECT i.categoria
  FROM public.lexis_merito_indice i
  WHERE i.empresa_id=p_empresa
    AND (p_owner IS NULL OR i.created_by=p_owner OR i.created_by IN (SELECT owner_id FROM owner_ids))
),
c AS (
  SELECT
    p.status,
    CASE
      WHEN upper(coalesce(p.status,'')) ~ '(ENCERRAD|ARQUIVAD|EXTINT|BAIXA[[:space:]]*DEFINITIVA|FINALIZAD)'
        THEN true
      WHEN nullif(trim(coalesce(p.status_interno,'')),'') IS NOT NULL
        THEN upper(trim(p.status_interno)) ~ '(ENCERRAD|ARQUIVAD|EXTINT|BAIXA[[:space:]]*DEFINITIVA|FINALIZAD)'
      WHEN lower(coalesce(p.dados->>'via_scan_auto_encerrar','false'))='true'
        OR p.dados->'operacao_sistema'->>'tipo'='SCAN_AUTO_ENCERRAR'
        THEN true
      ELSE upper(coalesce(
        nullif(p.dados->>'situacao',''),
        nullif(p.dados->>'SITUACAO',''),
        nullif(p.dados->>'status_interno',''),
        nullif(p.dados->>'statusManual',''),
        nullif(p.dados->>'STATUS_MANUAL',''),
        nullif(p.status,''),
        nullif(p.dados->>'status',''),
        'EM ANDAMENTO'
      )) ~ '(ENCERRAD|ARQUIVAD|EXTINT|BAIXA[[:space:]]*DEFINITIVA|FINALIZAD)'
    END AS closed_crm,
    p.em_cumprimento_sentenca,
    p.cumprimento_pendente_necessario,
    p.dados,
    p.status_executivo,
    p.detalhes_execucao,
    p.dados->>'merito_fonte' AS fonte,
    p.dados->'merito_datajud_20261022'->>'resultado' AS resultado,
    (
      lower(coalesce(p.dados->>'status_executivo',''))='ativo'
      OR lower(coalesce(p.status_executivo,''))='ativo'
      OR lower(coalesce(p.detalhes_execucao->>'status_executivo',''))='ativo'
      OR lower(coalesce(p.dados->>'cumprimento_ativo','false'))='true'
      OR lower(coalesce(p.detalhes_execucao->>'cumprimento_ativo','false'))='true'
    ) AS exec_active,
    (
      lower(coalesce(p.dados->>'status_executivo','')) ~ '(encerrad|extint|arquiv|baixad)'
      OR lower(coalesce(p.status_executivo,'')) ~ '(encerrad|extint|arquiv|baixad)'
      OR lower(coalesce(p.detalhes_execucao->>'status_executivo','')) ~ '(encerrad|extint|arquiv|baixad)'
      OR lower(coalesce(p.dados->>'cumprimento_encerrado','false'))='true'
      OR lower(coalesce(p.detalhes_execucao->>'cumprimento_encerrado','false'))='true'
    ) AS exec_closed
  FROM public.processos p
  WHERE p.empresa_id=p_empresa
    AND (p_owner IS NULL OR p.created_by=p_owner OR p.created_by IN (SELECT owner_id FROM owner_ids))
),
base AS (
  SELECT
    count(*) AS total,
    count(*) FILTER(WHERE categoria='procedente') AS procedentes,
    count(*) FILTER(WHERE categoria='improcedente') AS improcedentes,
    count(*) FILTER(WHERE categoria='parcial') AS parciais,
    count(*) FILTER(WHERE categoria='divergente') AS divergentes,
    count(*) FILTER(WHERE categoria='sem_indicador') AS sem_indicador
  FROM cats
),
exec_counts AS (
  SELECT
    count(*) FILTER(
      WHERE em_cumprimento_sentenca IS TRUE AND exec_active AND NOT exec_closed
    ) AS cumprimentos_ativos,
    count(*) FILTER(
      WHERE cumprimento_pendente_necessario IS TRUE AND NOT exec_active AND NOT exec_closed
    ) AS cumprimentos_pendentes,
    count(*) FILTER(
      WHERE em_cumprimento_sentenca IS TRUE AND NOT exec_active AND NOT exec_closed
    ) AS cumprimentos_revisar,
    count(*) FILTER(
      WHERE em_cumprimento_sentenca IS TRUE OR cumprimento_pendente_necessario IS TRUE
    ) AS cumprimentos_sinalizados,
    count(*) FILTER(WHERE exec_closed) AS cumprimentos_encerrados
  FROM c
),
oficial AS (
  SELECT
    count(*) FILTER(WHERE closed_crm) AS encerrados,
    count(*) FILTER(WHERE closed_crm AND em_cumprimento_sentenca) AS encerrados_cumprimento,
    count(*) FILTER(WHERE closed_crm AND fonte='datajud_tpu_2026-10-22' AND resultado='improcedente') AS improcedentes,
    count(*) FILTER(WHERE closed_crm AND fonte='datajud_tpu_2026-10-22' AND resultado='procedente') AS procedentes,
    count(*) FILTER(WHERE closed_crm AND fonte='datajud_tpu_2026-10-22' AND resultado='parcial') AS parciais,
    count(*) FILTER(WHERE closed_crm AND fonte='datajud_tpu_2026-10-22' AND resultado='conflito_resultados') AS divergentes,
    count(*) FILTER(WHERE closed_crm AND resultado='sem_merito') AS sem_merito,
    count(*) FILTER(WHERE closed_crm AND resultado='acordo_homologado') AS acordos,
    count(*) FILTER(WHERE closed_crm AND resultado='indeferimento_inicial') AS indeferimentos,
    count(*) FILTER(WHERE closed_crm AND resultado='cancelamento_distribuicao') AS cancelamentos,
    count(*) FILTER(WHERE closed_crm AND resultado='desistencia') AS desistencias,
    count(*) FILTER(WHERE closed_crm AND resultado='abandono') AS abandonos,
    count(*) FILTER(WHERE closed_crm AND resultado='nao_determinado') AS nao_determinados,
    count(*) FILTER(WHERE closed_crm AND resultado='nao_localizado') AS nao_localizados
  FROM c
)
SELECT jsonb_build_object(
  'total',base.total,
  'procedentes',base.procedentes,
  'improcedentes',base.improcedentes,
  'parciais',base.parciais,
  'divergentes',base.divergentes,
  'semIndicador',base.sem_indicador,
  'cumprimentosAtivos',exec_counts.cumprimentos_ativos,
  'cumprimentosPendentes',exec_counts.cumprimentos_pendentes,
  'cumprimentosRevisar',exec_counts.cumprimentos_revisar,
  'cumprimentosSinalizados',exec_counts.cumprimentos_sinalizados,
  'cumprimentosEncerrados',exec_counts.cumprimentos_encerrados,
  'criterio','Resultado classificado pelo motivo cadastrado e por campos estruturados explícitos. Resultado de movimentação não confirma trânsito em julgado ou resultado definitivo de recurso.',
  'oficial',jsonb_build_object(
    'encerrados',oficial.encerrados,'procedentes',oficial.procedentes,
    'improcedentes',oficial.improcedentes,'parciais',oficial.parciais,
    'divergentes',oficial.divergentes,'sem_merito',oficial.sem_merito,
    'acordos',oficial.acordos,'indeferimentos',oficial.indeferimentos,
    'cancelamentos',oficial.cancelamentos,'desistencias',oficial.desistencias,
    'abandonos',oficial.abandonos,'nao_determinados',oficial.nao_determinados,
    'nao_localizados',oficial.nao_localizados,
    'encerrados_cumprimento',oficial.encerrados_cumprimento,
    'sem_classificacao',oficial.encerrados-(oficial.procedentes+oficial.improcedentes+oficial.parciais+oficial.divergentes+oficial.sem_merito+oficial.acordos+oficial.indeferimentos+oficial.cancelamentos+oficial.desistencias+oficial.abandonos+oficial.nao_determinados+oficial.nao_localizados)
  ),
  'consultadoEm',now()
)
FROM base CROSS JOIN oficial CROSS JOIN exec_counts;
$function$;
CREATE OR REPLACE FUNCTION public.lexis_retorno_snapshot(p_empresa uuid, p_owner uuid DEFAULT NULL::uuid, p_dias integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH owner_ids AS (
 SELECT id owner_id FROM public.usuarios WHERE empresa_id=p_empresa AND (id=p_owner OR auth_user_id=p_owner)
 UNION
 SELECT auth_user_id owner_id FROM public.usuarios WHERE empresa_id=p_empresa AND (id=p_owner OR auth_user_id=p_owner)
), carteira AS (
 SELECT p.id,p.ultimo_retorno,CASE
      WHEN upper(coalesce(p.status,'')) ~ '(ENCERRAD|ARQUIVAD|EXTINT|BAIXA[[:space:]]*DEFINITIVA|FINALIZAD)'
        THEN true
      WHEN nullif(trim(coalesce(p.status_interno,'')),'') IS NOT NULL
        THEN upper(trim(p.status_interno)) ~ '(ENCERRAD|ARQUIVAD|EXTINT|BAIXA[[:space:]]*DEFINITIVA|FINALIZAD)'
      WHEN lower(coalesce(p.dados->>'via_scan_auto_encerrar','false'))='true'
        OR p.dados->'operacao_sistema'->>'tipo'='SCAN_AUTO_ENCERRAR'
        THEN true
      ELSE upper(coalesce(
        nullif(p.dados->>'situacao',''),
        nullif(p.dados->>'SITUACAO',''),
        nullif(p.dados->>'status_interno',''),
        nullif(p.dados->>'statusManual',''),
        nullif(p.dados->>'STATUS_MANUAL',''),
        nullif(p.status,''),
        nullif(p.dados->>'status',''),
        'EM ANDAMENTO'
      )) ~ '(ENCERRAD|ARQUIVAD|EXTINT|BAIXA[[:space:]]*DEFINITIVA|FINALIZAD)'
    END AS closed_crm
 FROM public.processos p
 WHERE p.empresa_id=p_empresa AND (p_owner IS NULL OR p.created_by=p_owner
 OR p.created_by IN(SELECT owner_id FROM owner_ids))
), ativos AS (
 SELECT * FROM carteira
 WHERE NOT closed_crm
), ref AS (
 SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date hoje, GREATEST(1,LEAST(p_dias,365)) dias
)
SELECT jsonb_build_object(
 'ativos',count(ativos.id),
 'nuncaRegistrado',count(ativos.id) FILTER (WHERE ultimo_retorno IS NULL),
 'antigos',count(ativos.id) FILTER (WHERE ultimo_retorno IS NOT NULL AND ultimo_retorno <= (ref.hoje-ref.dias)),
 'semRetornoLongo',count(ativos.id) FILTER (WHERE ultimo_retorno IS NULL OR ultimo_retorno <= (ref.hoje-ref.dias)),
 'limiarDias',ref.dias,
 'dataCorte',ref.hoje-ref.dias,
 'consultadoEm',now()
) FROM ref LEFT JOIN ativos ON true GROUP BY ref.dias,ref.hoje;
$function$;
ANALYZE public.processos;
ANALYZE public.auditoria_logs_app;
ANALYZE public.usuarios;
ANALYZE public.lexis_merito_indice;
