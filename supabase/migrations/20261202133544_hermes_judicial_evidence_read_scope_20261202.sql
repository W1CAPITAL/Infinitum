grant select on table public.hermes_portfolio_scans to authenticated;
grant select on table public.hermes_stalled_reviews to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='hermes_portfolio_scans'
      and policyname='hermes_portfolio_scans_lexis_company_read'
  ) then
    create policy hermes_portfolio_scans_lexis_company_read
      on public.hermes_portfolio_scans
      for select to authenticated
      using (
        (select auth.uid()) is not null
        and (
          empresa_id = (select public.get_user_empresa_id())
          or (select public.is_superadmin())
        )
      );
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='hermes_stalled_reviews'
      and policyname='hermes_stalled_reviews_lexis_company_read'
  ) then
    create policy hermes_stalled_reviews_lexis_company_read
      on public.hermes_stalled_reviews
      for select to authenticated
      using (
        (select auth.uid()) is not null
        and (
          empresa_id = (select public.get_user_empresa_id())
          or (select public.is_superadmin())
        )
      );
  end if;
end
$$;

create or replace function public.get_hermes_judicial_evidence(p_empresa_id uuid)
returns table (
  processo_id bigint,
  process_number text,
  checked_at timestamptz,
  legal_aid jsonb,
  events jsonb
)
language sql
stable
security invoker
set search_path to public, pg_temp
as $function$
  with authorized_company as (
    select p_empresa_id as empresa_id
    where (select auth.uid()) is not null
      and (
        p_empresa_id = (select public.get_user_empresa_id())
        or (select public.is_superadmin())
      )
  ),
  scan_rows as (
    select
      h.processo_id,
      p.protocolo_ref as process_number,
      h.checked_at,
      nullif(h.findings->'legalAid', 'null'::jsonb) as legal_aid,
      coalesce((
        select jsonb_agg(e || jsonb_build_object('number', p.protocolo_ref)
                         order by coalesce(e->>'date', e->>'at') desc)
        from jsonb_array_elements(
          case when jsonb_typeof(h.events)='array' then h.events else '[]'::jsonb end
        ) e
        where coalesce(e->>'text', e->>'description', e->>'title', '')
          ~* '(gratuidade|justi.{0,3}gratuita|assist.{0,3}judici.ria|\mAJG\M|\mJG\M)'
      ), '[]'::jsonb) as events
    from public.hermes_portfolio_scans h
    join authorized_company a on a.empresa_id=h.empresa_id
    join public.processos p on p.id=h.processo_id and p.empresa_id=h.empresa_id
  ),
  stalled_rows as (
    select
      s.processo_id,
      p.protocolo_ref as process_number,
      s.checked_at,
      null::jsonb as legal_aid,
      coalesce((
        select jsonb_agg(e || jsonb_build_object('number', p.protocolo_ref)
                         order by coalesce(e->>'date', e->>'at') desc)
        from jsonb_array_elements(
          case when jsonb_typeof(s.evidence)='array' then s.evidence else '[]'::jsonb end
        ) e
        where coalesce(e->>'text', e->>'description', e->>'title', '')
          ~* '(gratuidade|justi.{0,3}gratuita|assist.{0,3}judici.ria|\mAJG\M|\mJG\M)'
      ), '[]'::jsonb) as events
    from public.hermes_stalled_reviews s
    join authorized_company a on a.empresa_id=s.empresa_id
    join public.processos p on p.id=s.processo_id and p.empresa_id=s.empresa_id
  ),
  snapshot_rows as (
    select
      p.id as processo_id,
      p.protocolo_ref as process_number,
      c.checked_at,
      null::jsonb as legal_aid,
      coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'source', coalesce(e->>'source', upper(c.source)),
            'date', coalesce(e->>'date', e->>'at'),
            'text', coalesce(e->>'text', e->>'description', e->>'title'),
            'url', coalesce(e->>'url', e->>'source_url'),
            'number', p.protocolo_ref
          ) order by coalesce(e->>'date', e->>'at') desc
        )
        from jsonb_array_elements(
          case when jsonb_typeof(c.payload->'items')='array' then c.payload->'items' else '[]'::jsonb end
        ) e
        where coalesce(e->>'text', e->>'description', e->>'title', '')
          ~* '(gratuidade|justi.{0,3}gratuita|assist.{0,3}judici.ria|\mAJG\M|\mJG\M)'
      ), '[]'::jsonb) as events
    from public.crm_judicial_snapshots c
    join authorized_company a on a.empresa_id=c.empresa_id
    join public.processos p
      on p.empresa_id=c.empresa_id
     and regexp_replace(coalesce(p.protocolo_ref,''), '\D', '', 'g')
       = regexp_replace(coalesce(c.process_number,''), '\D', '', 'g')
  )
  select * from scan_rows
   where legal_aid is not null or jsonb_array_length(events)>0
  union all
  select * from stalled_rows
   where jsonb_array_length(events)>0
  union all
  select * from snapshot_rows
   where jsonb_array_length(events)>0
  order by process_number, checked_at desc;
$function$;

grant execute on function public.get_hermes_judicial_evidence(uuid) to authenticated;
