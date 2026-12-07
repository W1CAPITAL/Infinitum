-- Expose only archived judicial readings belonging to the operator's company.
drop policy if exists infinitum_hermes_archived_readings_select on public.hermes_office_events;
create policy infinitum_hermes_archived_readings_select
 on public.hermes_office_events
 for select to authenticated
 using (
  (select auth.uid()) is not null
  and (select auth.jwt()->>'client_id') is null
  and empresa_id=(select public.get_user_empresa_id())
  and processo_id is not null
  and kind='judicial_scan'
  and status in ('completed','warning')
  and exists (
   select 1 from public.processos p
   where p.id=hermes_office_events.processo_id and p.empresa_id=hermes_office_events.empresa_id
  )
 );

grant select (id,empresa_id,processo_id,kind,status,recorded_at,title,detail)
 on public.hermes_office_events to authenticated;
