'use client';
import {useEffect,useState} from 'react';
import {JudicialEvents} from './judicial-consultation-result';
import {hermesReadingStatus,loadHermesArchive,loadHermesPortfolio,loadHermesScan,savedHermesHistory} from '../lib/hermes-portfolio-readings.mjs';

const REFRESH_MS=60_000;
const timestamp=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
const day=value=>String(value).slice(0,10).split('-').reverse().join('/');
const dateTime=value=>value&&Number.isFinite(Date.parse(value))?timestamp.format(new Date(value)):'Horário não registrado';
const sourceStatus=value=>value===true?'Verificado':value===false?'Sem confirmação':'Pendente';

export function useHermesReadings(db,companyId,processId=null,includeArchive=false){
 const [state,setState]=useState(null);
 useEffect(()=>{
  if(!companyId)return;
  let active=true,inFlight=false;
  function current(old){
   return old?.db===db&&old?.companyId===companyId&&old?.processId===processId?old:{db,companyId,processId};
  }
  async function refresh(){
   if(inFlight||document.visibilityState==='hidden')return;
   inFlight=true;
   const reading=processId==null
    ?loadHermesPortfolio(db,companyId).then(rows=>new Map(rows.map(row=>[String(row.processo_id),row])))
    :loadHermesScan(db,companyId,processId);
   const [latest,archive]=await Promise.allSettled([
    reading,includeArchive?loadHermesArchive(db,companyId,processId):Promise.resolve([])
   ]);
   if(active)setState(old=>{
    const previous=current(old);
    return {...previous,
     data:latest.status==='fulfilled'?latest.value:previous.data,
     archive:archive.status==='fulfilled'?archive.value:previous.archive,
     error:latest.status==='rejected',archiveError:archive.status==='rejected'};
   });
   inFlight=false;
  }
  void refresh();
  const timer=window.setInterval(refresh,REFRESH_MS);
  document.addEventListener('visibilitychange',refresh);
  return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
 },[db,companyId,processId,includeArchive]);
 return state?.db===db&&state?.companyId===companyId&&state?.processId===processId?state:{};
}

export function HermesReadingSummary({scan,error,loading,compact=false}){
 const status=hermesReadingStatus(scan);
 const last=scan?.attempted_at||scan?.checked_at;
 const latestEvent=[scan?.last_datajud_movement_at,scan?.last_djen_publication_at,scan?.last_court_movement_at].filter(Boolean).sort().at(-1);
 return <div className="lx-hermes-summary">
  <span className={'lx-status lx-status--'+status.tone}>{!scan&&(loading||error)?error?'Leituras indisponíveis':'Carregando leitura…':status.label}</span>
  {last&&<small className="inf-portfolio-court">Última análise em {dateTime(last)}</small>}
  {compact&&latestEvent&&<small className="inf-portfolio-court">Último registro salvo em {day(latestEvent)}</small>}
 </div>;
}

export default function HermesPortfolioReading({db,companyId,processId}){
 const {data:scan,error,archive=[],archiveError}=useHermesReadings(db,companyId,processId,true);
 const events=savedHermesHistory(scan);
 const findings=[
  ['Justiça gratuita','legalAid'],['Sentença','verdict'],['Cumprimento de sentença','enforcement'],
  ['Custas','courtCosts'],['Honorários','attorneyFees']
 ].flatMap(([label,key])=>{
  const finding=scan?.findings?.[key];
  const parts=[finding?.value||finding?.status,finding?.excerpt||finding?.text]
   .filter(value=>typeof value==='string'&&value.trim());
  return parts.length?[[label,parts.join(' · ')]]:[];
 });
 return <section className="lx-saved-history" aria-label="Leitura salva do Hermes">
  <h3>Última leitura do Hermes</h3>
  <HermesReadingSummary scan={scan} error={error} loading={scan===undefined}/>
  {error&&scan&&<p role="status">A atualização do histórico está indisponível. Exibindo a leitura carregada anteriormente.</p>}
  {scan&&<>
   {scan.checked_at&&scan.checked_at!==scan.attempted_at&&<p>Verificação registrada em {dateTime(scan.checked_at)}</p>}
   <div className="lx-source-results">
    <section><strong>DataJud · movimentações</strong><p>{sourceStatus(scan.datajud_ok)}</p>
     {scan.last_datajud_movement_at&&<p>Última movimentação salva em {day(scan.last_datajud_movement_at)}</p>}</section>
    <section><strong>DJEN · publicações</strong><p>{sourceStatus(scan.djen_ok)}</p>
     {scan.last_djen_publication_at&&<p>Última publicação salva em {day(scan.last_djen_publication_at)}</p>}</section>
   </div>
   {scan.last_court_movement_at&&<p>Última movimentação registrada pelo tribunal em {day(scan.last_court_movement_at)}.</p>}
    {(scan.datajud_indexed_at||scan.datajud_updated_at)&&<p>Índice DataJud: {scan.datajud_indexed_at?dateTime(scan.datajud_indexed_at):'sem data de indexação'} · atualização da fonte: {scan.datajud_updated_at?dateTime(scan.datajud_updated_at):'não informada'}</p>}
    {scan.tribunal_api_ok&&<p>Conector do tribunal: {scan.tribunal_api_source||'verificado'} · {scan.tribunal_api_checked_at?dateTime(scan.tribunal_api_checked_at):'data não informada'}</p>}
    {scan.source_errors&&Object.entries(scan.source_errors).filter(([,value])=>value).map(([source,value])=><p key={source} className="lx-source-error" role="status">{source}: {String(value)}</p>)}
   <p>{events.length===1?'1 registro salvo':events.length+' registros salvos'} nesta leitura.</p>
   {findings.length>0&&<details><summary>Resumo da análise</summary><dl>{findings.map(([label,value])=><div key={label}><dt><strong>{label}</strong></dt><dd>{value}</dd></div>)}</dl></details>}
   {events.length>0?<JudicialEvents items={events} title="Movimentações e publicações salvas pelo Hermes"/>:<p>Nenhum evento disponível na leitura salva.</p>}
  </>}
  {archiveError&&<p role="status">O histórico de leituras anteriores está temporariamente indisponível.</p>}
  {archive.length>0&&<details>
   <summary>Leituras anteriores do Hermes ({archive.length})</summary>
   {archive.map(entry=><article key={entry.id} className="lx-judicial-event">
    <small>{dateTime(entry.recorded_at)}</small>
    <h4>{entry.title}</h4>
    {entry.detail&&<p>{entry.detail}</p>}
   </article>)}
  </details>}
 </section>;
}
