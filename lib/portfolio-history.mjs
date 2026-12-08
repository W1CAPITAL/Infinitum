import {mergeEvents,dataJudSnapshotIsFromCourt} from './processos-oficiais.mjs';

const clean=value=>String(value??'').replace(/<[^>]*>/g,' ').replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim();
const safeDay=value=>{
 const day=String(value||'').slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null;
 const time=Date.parse(day+'T12:00:00Z');
 return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===day?day:null;
};
const safeOfficialUrl=value=>{
 try{const url=new URL(String(value||''));return url.protocol==='https:'&&(url.hostname==='jus.br'||url.hostname.endsWith('.jus.br'))?url.href:undefined}catch{return undefined}
};

/** Converte a última fotografia persistida do Hermes sem tratá-la como consulta em tempo real. */
export function savedHermesHistory(scan){
 if(!scan||!Array.isArray(scan.events))return [];
 const events=[],seen=new Set();
 for(const raw of scan.events.slice(0,250)){
  if(!raw||typeof raw!=='object'||!['DataJud','DJEN'].includes(raw.source))continue;
  const date=safeDay(raw.at),description=clean(raw.text).slice(0,2400);
  if(!date||!description)continue;
  const key=[raw.source,date,description.toLowerCase()].join('|');
  if(seen.has(key))continue;
  seen.add(key);
  events.push({
   id:'hermes|'+key,source:raw.source,date,
   title:raw.source==='DataJud'?'Movimentação processual (DataJud)':'Publicação no DJEN',
   description,link:safeOfficialUrl(raw.url),savedAt:scan.checked_at||scan.attempted_at||null,
   historical:true
  });
 }
 return events.sort((a,b)=>String(b.date).localeCompare(String(a.date))||a.source.localeCompare(b.source));
}

export function savedOfficialHistory(snapshots=[],number){
 const events=[];
 for(const row of snapshots){
  if(row.process_number!==number||row.payload?.ok!==true||!Array.isArray(row.payload?.items))continue;
  if(row.source==='datajud'){try{if(!dataJudSnapshotIsFromCourt(row.payload,number))continue}catch{continue}}
  if(!['djen','datajud'].includes(row.source))continue;
  for(const item of row.payload.items){
   if(item?.source!==(row.source==='djen'?'DJEN':'DataJud'))continue;
   events.push({...item,savedAt:row.checked_at});
  }
 }
 return mergeEvents(events);
}

export async function loadPortfolioHistory({db,companyId,processId,number}){
 if(!companyId||processId==null)throw Error('Histórico exige processo e empresa autorizados.');
 const [activities,snapshots,hermes]=await Promise.allSettled([
  db.from('tarefas_realizadas').select('id,descricao,categoria,data_realizacao,responsavel_auth_user_id,contato_cliente_confirmado,created_at')
   .eq('empresa_id',companyId).eq('processo_id',processId).order('created_at',{ascending:false}).limit(100),
  number?db.from('crm_judicial_snapshots').select('process_number,source,checked_at,payload')
   .eq('empresa_id',companyId).eq('process_number',number).order('checked_at',{ascending:false}).limit(30):Promise.resolve({data:[]}),
  db.from('hermes_portfolio_scans').select('state,attempted_at,checked_at,datajud_ok,djen_ok,last_datajud_movement_at,last_djen_publication_at,source_errors,events,findings,datajud_indexed_at,datajud_updated_at,tribunal_api_ok,tribunal_api_source,tribunal_api_checked_at')
   .eq('empresa_id',companyId).eq('processo_id',processId).order('checked_at',{ascending:false}).limit(1)
 ]);
 const errors=[];
 const read=(result,label)=>{
  if(result.status==='rejected'||result.value.error){errors.push(label+': '+String(result.reason?.message||result.value?.error?.message||'consulta indisponível'));return []}
  return result.value.data||[];
 };
 const activityRows=read(activities,'Histórico de atendimentos');
 const officialRows=read(snapshots,'Histórico judicial salvo');
 const scanData=hermes.status==='fulfilled'&&!hermes.value.error?hermes.value.data:null;
 const scanResult=Array.isArray(scanData)?scanData[0]||null:scanData||null;
 if(hermes.status==='rejected'||hermes.value?.error)errors.push('Última leitura Hermes: '+String(hermes.reason?.message||hermes.value?.error?.message||'consulta indisponível'));
 return {
  activities:activityRows,officialItems:savedOfficialHistory(officialRows,number),
  hermesScan:scanResult,hermesItems:savedHermesHistory(scanResult),errors
 };
}
