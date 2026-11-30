CREATE OR REPLACE FUNCTION public.lexis_desktop_relatorio_snapshot(p_periodo text DEFAULT 'mes'::text, p_owner uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_empresa uuid;
  v_cargo text;
  v_role text;
  v_is_supervisor boolean;
  v_owner uuid;
  v_portfolio jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessão necessária' USING ERRCODE='42501';
  END IF;
  IF p_periodo NOT IN ('esta_semana','semana_passada','mes') THEN
    RAISE EXCEPTION 'Período inválido' USING ERRCODE='22023';
  END IF;

  SELECT u.empresa_id,coalesce(u.cargo,''),coalesce(u.role,'')
    INTO v_empresa,v_cargo,v_role
  FROM public.usuarios u
  WHERE u.auth_user_id=v_uid AND u.empresa_id IS NOT NULL
  LIMIT 1;

  IF v_empresa IS NULL THEN
    RAISE EXCEPTION 'Organização não autorizada' USING ERRCODE='42501';
  END IF;

  v_is_supervisor := lower(v_cargo||' '||v_role) ~ '(super[[:space:]]*admin|supervisor|supervis[aã]o)';

  IF NOT v_is_supervisor AND p_owner IS NOT NULL AND p_owner<>v_uid THEN
    RAISE EXCEPTION 'Escopo não autorizado' USING ERRCODE='42501';
  END IF;

  v_owner := CASE WHEN v_is_supervisor THEN p_owner ELSE v_uid END;

  SELECT to_jsonb(s) INTO v_portfolio
  FROM public.lexis_portfolio_snapshot(v_empresa,v_owner) s
  LIMIT 1;

  RETURN jsonb_build_object(
    'empresa_id',v_empresa,
    'escopo',jsonb_build_object('carteira',CASE WHEN v_owner IS NULL THEN 'empresa' ELSE 'individual' END,'historico','empresa','atividades',CASE WHEN v_owner IS NULL THEN 'empresa' ELSE 'individual' END,'equipe',CASE WHEN v_is_supervisor THEN 'autorizada' ELSE 'restrita' END),
    'portfolio',v_portfolio,
    'merito',public.lexis_merito_snapshot(v_empresa,v_owner),
    'retorno',public.lexis_retorno_snapshot(v_empresa,v_owner,30),
    'desfechos',public.lexis_contagem_encerramento_snapshot(v_empresa,v_owner),
    'historico',public.lexis_atividade_kpis_periodo(v_empresa,p_periodo),
    'encerramentos',CASE WHEN v_is_supervisor THEN public.lexis_encerramentos_kpis_periodo(v_empresa,p_periodo) ELSE NULL END,
    'trabalho',CASE WHEN v_is_supervisor THEN public.lexis_trabalho_interno_periodo(v_empresa,p_periodo) ELSE NULL END,
    'equipe',CASE WHEN v_is_supervisor THEN public.lexis_relatorio_equipe_periodo(v_empresa,p_periodo) ELSE NULL END,
    'atividadesRegistradas',public.lexis_desktop_atividades_registradas_snapshot(v_empresa,v_owner)
  );
END;
$function$;
