-- Keep the company report on the shared LexisPredict snapshot.
-- Coverage distinguishes missing judicial and outcome evidence from an observed zero.
-- Company administrators only receive aggregates from the operational tables.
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
    coalesce(i.categoria, 'sem_indicador') AS categoria_cadastral,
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
  LEFT JOIN public.lexis_merito_indice i ON i.processo_id=p.id AND i.empresa_id=p.empresa_id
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
cadastro_encerrado AS (
  SELECT
    count(*) FILTER (WHERE categoria_cadastral='procedente') AS procedentes,
    count(*) FILTER (WHERE categoria_cadastral='improcedente') AS improcedentes,
    count(*) FILTER (WHERE categoria_cadastral='parcial') AS parciais,
    count(*) FILTER (WHERE categoria_cadastral='divergente') AS divergentes,
    count(*) FILTER (WHERE categoria_cadastral='sem_indicador') AS sem_indicador
  FROM c
  WHERE closed_crm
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
    count(*) FILTER(WHERE closed_crm AND nullif(btrim(resultado),'') IS NOT NULL) AS registros_auditados,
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
  'cadastroEncerrados',to_jsonb(cadastro_encerrado),
  'oficial',jsonb_build_object(
    'registros_auditados',oficial.registros_auditados,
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
FROM base CROSS JOIN oficial CROSS JOIN exec_counts CROSS JOIN cadastro_encerrado;
$function$;

CREATE OR REPLACE FUNCTION public.lexis_contagem_encerramento_snapshot(p_empresa uuid, p_owner uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH owner_ids AS (
 SELECT id AS owner_id FROM public.usuarios WHERE empresa_id=p_empresa AND (id=p_owner OR auth_user_id=p_owner)
 UNION
 SELECT auth_user_id AS owner_id FROM public.usuarios WHERE empresa_id=p_empresa AND (id=p_owner OR auth_user_id=p_owner)
), rows AS (
 SELECT p.dados->'contagem_encerramento_20261022' AS cls
 FROM public.processos p
 WHERE p.empresa_id=p_empresa AND p.status='Encerrado'
 AND (p_owner IS NULL OR p.created_by=p_owner OR p.created_by IN (SELECT owner_id FROM owner_ids))
)
SELECT jsonb_build_object(
 'total',count(*),
 'registros_classificados',count(*) FILTER (
   WHERE jsonb_typeof(cls)='object' AND (
     nullif(btrim(cls->>'tipo_de_desfecho'),'') IS NOT NULL
     OR nullif(btrim(cls->>'cumprimento'),'') IS NOT NULL
     OR nullif(btrim(cls->>'recebimento'),'') IS NOT NULL
     OR cls->>'ausencia_de_retorno_mencionada' IN ('true','false')
   )
 ),
 'outros_formais',count(*) FILTER(WHERE cls->>'tipo_de_desfecho' IN
   ('indeferimento_da_inicial','cancelamento_da_distribuicao','desistencia','abandono','extincao_sem_merito','acordo_homologado')),
 'cumprimentos_encerrados_indicados',count(*) FILTER(WHERE cls->>'cumprimento'='encerramento_informado_no_cadastro_verificar_decisao'),
 'recebimento_relatado',count(*) FILTER(WHERE cls->>'recebimento'='relato_no_cadastro_sem_comprovante_validado'),
 'sem_comprovacao_recebimento',count(*) FILTER(WHERE cls->>'recebimento'='sem_comprovacao_de_recebimento_no_registro_consultado'),
 'falta_retorno_mencionada',count(*) FILTER(WHERE cls->>'ausencia_de_retorno_mencionada'='true'),
 'criterio','Encerramentos e resultado judicial sao categorias separadas. Relato nao equivale a comprovante; sem comprovante nao significa que o cliente nao recebeu. Encerramento do cumprimento precisa da decisao especifica.'
)
FROM rows
$function$;

CREATE OR REPLACE FUNCTION public.lexis_desktop_relatorio_snapshot(p_periodo text DEFAULT 'mes'::text, p_owner uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_uid uuid := auth.uid();
 v_empresa uuid; v_cargo text; v_role text; v_is_supervisor boolean; v_owner uuid;
 v_portfolio jsonb; v_historico jsonb; v_equipe jsonb; v_atividades jsonb;
 v_operacional_admin boolean; v_encerramentos_operacionais jsonb; v_trabalho_operacional jsonb;
 v_inicio date; v_fim date; v_atividades_periodo bigint;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária' USING ERRCODE='42501'; END IF;
 IF p_periodo IS NULL OR p_periodo NOT IN ('esta_semana','semana_passada','mes') THEN RAISE EXCEPTION 'Período inválido' USING ERRCODE='22023'; END IF;
 IF (SELECT count(*) FROM public.usuarios u WHERE u.auth_user_id=v_uid AND u.empresa_id IS NOT NULL) <> 1 THEN
  RAISE EXCEPTION 'Vínculo único com organização necessário' USING ERRCODE='42501';
 END IF;
 SELECT u.empresa_id,coalesce(u.cargo,''),coalesce(u.role,'') INTO v_empresa,v_cargo,v_role
 FROM public.usuarios u WHERE u.auth_user_id=v_uid AND u.empresa_id IS NOT NULL;
 v_is_supervisor := lower(v_cargo||' '||v_role) ~ '(super[[:space:]]*admin|supervisor|supervis[aã]o)';
 IF p_owner IS NOT NULL AND p_owner<>v_uid AND (NOT v_is_supervisor OR NOT EXISTS(
  SELECT 1 FROM public.usuarios u WHERE u.empresa_id=v_empresa AND u.auth_user_id=p_owner
 )) THEN RAISE EXCEPTION 'Escopo não autorizado' USING ERRCODE='42501'; END IF;
 -- NULL means the company, matching the existing authorized portfolio RPC and company SELECT policies.
 v_owner:=p_owner;
 v_operacional_admin:=v_owner IS NULL AND (lower(btrim(v_cargo))='administrador' OR lower(btrim(v_role)) IN ('admin','administrador'));
 v_inicio:=CASE WHEN p_periodo='semana_passada' THEN date_trunc('week',now() AT TIME ZONE 'America/Sao_Paulo')::date-7 WHEN p_periodo='mes' THEN date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo')::date ELSE date_trunc('week',now() AT TIME ZONE 'America/Sao_Paulo')::date END;
 v_fim:=CASE WHEN p_periodo='semana_passada' THEN v_inicio+6 WHEN p_periodo='mes' THEN (now() AT TIME ZONE 'America/Sao_Paulo')::date ELSE v_inicio+6 END;
 SELECT to_jsonb(s) INTO v_portfolio FROM public.lexis_portfolio_snapshot(v_empresa,v_owner) s LIMIT 1;
 v_historico:=public.lexis_atividade_kpis_periodo(v_empresa,p_periodo);
 v_atividades:=public.lexis_desktop_atividades_registradas_snapshot(v_empresa,v_owner);
 SELECT count(*) INTO v_atividades_periodo FROM public.tarefas_realizadas t WHERE t.empresa_id=v_empresa AND t.data_realizacao BETWEEN v_inicio AND v_fim AND (v_owner IS NULL OR t.responsavel_auth_user_id=v_owner);
 IF v_is_supervisor THEN
  v_equipe:=public.lexis_relatorio_equipe_periodo(v_empresa,p_periodo);
 ELSIF v_owner IS NULL THEN
  -- Operational aggregates only, from existing company-readable member/process/task/audit sources.
  -- Do not access registros_trabalho_analitico or disclose client names, CNJs, descriptions or private investigations.
  WITH membros AS (
   SELECT u.auth_user_id,u.nome,u.cargo FROM public.usuarios u WHERE u.empresa_id=v_empresa
    AND u.auth_user_id IS NOT NULL AND upper(btrim(coalesce(u.nome,''))) NOT IN ('W1 CONTROL','SISTEMA INTERNO','SUPERVISÃO','SUPERVISAO','GET')
    AND btrim(coalesce(u.nome,''))<>''
  ), atend AS (
   SELECT x FROM jsonb_array_elements(coalesce(v_historico->'porUsuario','[]'::jsonb)) x
  ), ed AS (
   SELECT l.auth_user_id,count(*) eventos,count(DISTINCT regexp_replace(coalesce(l.protocolo_ref,''),'[^0-9]','','g')) processos
   FROM public.auditoria_logs_app l JOIN membros m ON m.auth_user_id=l.auth_user_id
   WHERE l.empresa_id=v_empresa AND l.action='edicao' AND l.created_at >= (v_inicio::timestamp AT TIME ZONE 'America/Sao_Paulo')
    AND l.created_at < ((v_fim+1)::timestamp AT TIME ZONE 'America/Sao_Paulo') AND length(regexp_replace(coalesce(l.protocolo_ref,''),'[^0-9]','','g'))=20
   GROUP BY l.auth_user_id
  ), tarefas AS (
   SELECT t.responsavel_auth_user_id,count(*) registros,count(*) FILTER(WHERE t.categoria='atendimento') contato,
    count(*) FILTER(WHERE t.categoria='atendimento' AND t.contato_cliente_confirmado) contatos_declarados,
    count(*) FILTER(WHERE t.categoria<>'atendimento') internas,count(DISTINCT nullif(regexp_replace(coalesce(t.protocolo_ref,''),'[^0-9]','','g'),'')) processos
   FROM public.tarefas_realizadas t WHERE t.empresa_id=v_empresa AND t.data_realizacao BETWEEN v_inicio AND v_fim GROUP BY t.responsavel_auth_user_id
  )
  SELECT jsonb_build_object('periodo',p_periodo,'inicio',v_inicio,'fim',v_fim,'pessoas',coalesce(jsonb_agg(jsonb_build_object(
   'userId',m.auth_user_id,'nome',m.nome,'cargo',m.cargo,
   'carteira',jsonb_build_object('total',p.total,'ativos',p.ativos,'encerrados',p.encerrados),
   'atendimentos',jsonb_build_object('eventos',coalesce((a.x->>'atendimentosEventos')::bigint,0),'processos',coalesce((a.x->>'atendimentosProcessos')::bigint,0)),
   'encerramentos',jsonb_build_object('eventos',coalesce((a.x->>'encerramentosEventos')::bigint,0),'processos',coalesce((a.x->>'encerramentosProcessos')::bigint,0)),
   'edicoes',jsonb_build_object('eventos',coalesce(ed.eventos,0),'processos',coalesce(ed.processos,0)),
   'atividades',jsonb_build_object('registros',coalesce(t.registros,0),'contato',coalesce(t.contato,0),'contatosDeclarados',coalesce(t.contatos_declarados,0),'internas',coalesce(t.internas,0),'processos',coalesce(t.processos,0),'categorias','[]'::jsonb,'recentes','[]'::jsonb),
   -- Shape compatibility for older clients; private measures remain null, never fabricated zeroes.
   'trabalho',jsonb_build_object('registros',NULL::bigint,'processos',NULL::bigint,'entregas',NULL::bigint,'verificacoesLote',NULL::bigint,'categorias','[]'::jsonb,'entregasRecentes','[]'::jsonb)
   ) ORDER BY m.nome),'[]'::jsonb),'nota','Resumo operacional da empresa. Carteira por cadastrador, atendimento por executor. Investigações internas reservadas à supervisão.')
  INTO v_equipe
  FROM membros m CROSS JOIN LATERAL public.lexis_portfolio_snapshot(v_empresa,m.auth_user_id) p
  LEFT JOIN atend a ON a.x->>'userId'=m.auth_user_id::text LEFT JOIN ed ON ed.auth_user_id=m.auth_user_id LEFT JOIN tarefas t ON t.responsavel_auth_user_id=m.auth_user_id;
 END IF;
 IF NOT v_is_supervisor AND v_operacional_admin THEN
  v_encerramentos_operacionais:=public.lexis_encerramentos_kpis_periodo(v_empresa,p_periodo)
   - ARRAY['testesAdministrativos','testesRevertidos','testesSemReversao']::text[];

  WITH atividades AS (
   SELECT t.responsavel_auth_user_id, t.contato_cliente_confirmado,
     coalesce(nullif(btrim(t.categoria),''),'nao_informado') AS categoria,
     coalesce(nullif(regexp_replace(t.protocolo_ref,'[^0-9]','','g'),''), t.processo_id::text) AS processo
   FROM public.tarefas_realizadas t
   WHERE t.empresa_id=v_empresa AND t.data_realizacao BETWEEN v_inicio AND v_fim
     AND lower(btrim(coalesce(t.categoria,''))) <> 'atendimento'
     AND lower(coalesce(t.categoria,'')) !~ '(^|[^a-z])testes?([^a-z]|$)'
  ), categorias AS (
   SELECT categoria,count(*) registros,count(DISTINCT processo) processos
   FROM atividades GROUP BY categoria
  ), pessoas AS (
   SELECT u.nome,count(*) registros,count(DISTINCT a.processo) processos
   FROM atividades a JOIN public.usuarios u
     ON u.auth_user_id=a.responsavel_auth_user_id AND u.empresa_id=v_empresa
   WHERE btrim(coalesce(u.nome,''))<>'' AND upper(btrim(u.nome)) NOT IN ('W1 CONTROL','SISTEMA INTERNO','SUPERVISÃO','SUPERVISAO','GET')
   GROUP BY u.auth_user_id,u.nome
  )
  SELECT jsonb_build_object(
   'registros',count(*),
   'processosDistintos',count(DISTINCT processo),
   'comContatoConfirmado',count(*) FILTER (WHERE contato_cliente_confirmado),
   'porCategoria',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.registros DESC,c.categoria) FROM categorias c),'[]'::jsonb),
   'porUsuario',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.registros DESC,p.nome) FROM pessoas p),'[]'::jsonb)
  ) INTO v_trabalho_operacional FROM atividades;
 END IF;
 RETURN jsonb_build_object(
  'empresa_id',v_empresa,
  'escopo',jsonb_build_object('carteira',CASE WHEN v_owner IS NULL THEN 'empresa' ELSE 'individual' END,'historico','empresa','atividades',CASE WHEN v_owner IS NULL THEN 'empresa' ELSE 'individual' END,
   'equipe',CASE WHEN v_is_supervisor THEN 'autorizada' WHEN v_owner IS NULL THEN 'resumo_empresa' ELSE 'restrita' END,
   'supervisao',CASE WHEN v_is_supervisor THEN 'autorizada' ELSE 'restrita' END,'trabalho',CASE WHEN v_is_supervisor THEN 'empresa' ELSE 'restrito' END,
   'encerramentos',CASE WHEN v_is_supervisor THEN 'supervisao' WHEN v_operacional_admin THEN 'operacional' ELSE 'restrito' END),
  'portfolio',v_portfolio,'merito',public.lexis_merito_snapshot(v_empresa,v_owner),'retorno',public.lexis_retorno_snapshot(v_empresa,v_owner,30),
  'desfechos',public.lexis_contagem_encerramento_snapshot(v_empresa,v_owner),'historico',v_historico,
  'encerramentos',CASE WHEN v_is_supervisor THEN public.lexis_encerramentos_kpis_periodo(v_empresa,p_periodo) ELSE v_encerramentos_operacionais END,
  'trabalhoOperacional',v_trabalho_operacional,
  'trabalho',CASE WHEN v_is_supervisor THEN public.lexis_trabalho_interno_periodo(v_empresa,p_periodo) ELSE NULL END,
  'equipe',v_equipe,'atividadesRegistradas',v_atividades,'atividadesPeriodo',jsonb_build_object('total',v_atividades_periodo)
 );
END;
$function$;

