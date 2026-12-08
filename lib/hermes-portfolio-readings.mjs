import {fetchCompanyRows} from './lexis-company-data.mjs';
import {mergeEvents} from './processos-oficiais.mjs';
import {validDay} from './lexis-shared-portfolio.mjs';

const TABLE='hermes_portfolio_scans';
const SUMMARY_FIELDS=[
 'empresa_id','processo_id','state','attempted_at','checked_at','datajud_ok','djen_ok',
 'last_datajud_movement_at','last_djen_publication_at','last_court_movement_at',
 'source_errors','datajud_indexed_at','datajud_updated_at','tribunal_api_ok','tribunal_api_source','tribunal_api_checked_at'
].join(',');

export function loadHermesPortfolio(db,companyId){
 return fetchCompanyRows(db,TABLE,SUMMARY_FIELDS,companyId,{orderBy:'processo_id'});
}

export async function loadHermesScan(db,companyId,processId){
 if(!companyId||processId==null)throw Error('A leitura exige processo e empresa autorizados.');
 const {data,error}=await db.from(TABLE)
  .select(SUMMARY_FIELDS+',events,findings')
  .eq('empresa_id',companyId).eq('processo_id',processId).maybeSingle();
 if(error)throw Error(error.message);
 return data;
}

export async function loadHermesArchive(db,companyId,processId){
 if(!companyId||processId==null)throw Error('O histórico exige processo e empresa autorizados.');
 const {data,error}=await db.from('hermes_office_events').select('id,recorded_at,title,detail')
  .eq('empresa_id',companyId).eq('processo_id',processId).eq('kind','judicial_scan')
  .in('status',['completed','warning']).order('recorded_at',{ascending:false})
  .order('id',{ascending:false}).limit(100);
 if(error)throw Error(error.message);
 return data||[];
}

function officialLink(value){
 try{
  const url=new URL(value);
  if(url.protocol==='https:'&&/(^|\.)jus\.br$/.test(url.hostname)&&!url.username&&!url.password)return url.href;
 }catch{}
}

export function savedHermesHistory(scan){
 const events=Array.isArray(scan?.events)?scan.events:[];
 return mergeEvents(events.flatMap(event=>{
  const source=event?.source;
  const date=String(event?.date||event?.at||'').slice(0,10);
  if(!['DataJud','DJEN'].includes(source)||!validDay(date))return [];
  const description=String(event.description||event.text||'');
  return [{
   id:event.id||event.url||description,
   source,date,description,
   title:event.title||(source==='DJEN'?'Publicação oficial (DJEN)':'Movimentação processual (DataJud)'),
   link:officialLink(event.link||event.url)
  }];
 }));
}

export function hermesReadingStatus(scan){
 if(!scan)return {label:'Pendente de leitura',tone:'sem_data'};
 if(scan.state==='unavailable'||(scan.datajud_ok===false&&scan.djen_ok===false))return {label:'Fontes indisponíveis',tone:'vencido'};
 if(scan.state==='partial'||scan.datajud_ok===false||scan.djen_ok===false)return {label:'Leitura parcial',tone:'atencao'};
 if(scan.datajud_ok===true&&scan.djen_ok===true)return {label:'Leitura atualizada',tone:'em_dia'};
 return {label:'Leitura salva',tone:'sem_data'};
}
