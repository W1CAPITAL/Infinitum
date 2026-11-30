CREATE OR REPLACE FUNCTION public.lexis_desktop_relatorio_snapshot(p_periodo text DEFAULT 'mes', p_owner uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
 v_uid uuid := auth.uid();
 v_empresa uuid; v_cargo text; v_role text; v_is_supervisor boolean; v_owner uuid;
 v_portfolio jsonb; v_historico jsonb; v_equipe jsonb; v_atividades jsonb;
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
 RETURN jsonb_build_object(
  'empresa_id',v_empresa,
  'escopo',jsonb_build_object('carteira',CASE WHEN v_owner IS NULL THEN 'empresa' ELSE 'individual' END,'historico','empresa','atividades',CASE WHEN v_owner IS NULL THEN 'empresa' ELSE 'individual' END,
   'equipe',CASE WHEN v_is_supervisor THEN 'autorizada' WHEN v_owner IS NULL THEN 'resumo_empresa' ELSE 'restrita' END,
   'supervisao',CASE WHEN v_is_supervisor THEN 'autorizada' ELSE 'restrita' END,'trabalho',CASE WHEN v_is_supervisor THEN 'empresa' ELSE 'restrito' END),
  'portfolio',v_portfolio,'merito',public.lexis_merito_snapshot(v_empresa,v_owner),'retorno',public.lexis_retorno_snapshot(v_empresa,v_owner,30),
  'desfechos',public.lexis_contagem_encerramento_snapshot(v_empresa,v_owner),'historico',v_historico,
  'encerramentos',CASE WHEN v_is_supervisor THEN public.lexis_encerramentos_kpis_periodo(v_empresa,p_periodo) ELSE NULL END,
  'trabalho',CASE WHEN v_is_supervisor THEN public.lexis_trabalho_interno_periodo(v_empresa,p_periodo) ELSE NULL END,
  'equipe',v_equipe,'atividadesRegistradas',v_atividades,'atividadesPeriodo',jsonb_build_object('total',v_atividades_periodo)
 );
END;
$function$;
REVOKE ALL ON FUNCTION public.lexis_desktop_relatorio_snapshot(text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lexis_desktop_relatorio_snapshot(text,uuid) TO authenticated,service_role;
