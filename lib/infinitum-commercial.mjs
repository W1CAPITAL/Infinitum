import {normalizeClientName} from './infinitum-client-directory.mjs';
export const safeCells=r=>Array.isArray(r?.celulas)?r.celulas:[];
const array=v=>Array.isArray(v)?v:[];
const numeric=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const sum=(a,b)=>b==null?a:(a??0)+b;
const cents=v=>v==null?null:Math.round(v*100)/100;
const label=v=>String(v??'').trim()||'Não informado';
const key=v=>normalizeClientName(label(v));
export function saleDisplay(s={}){
 return {initial:numeric(s.valor_inicial_origem)??numeric(s.valor_bruto_informado),final:numeric(s.valor_final_origem)??numeric(s.valor_liquido_informado)??numeric(s.valor_historico_informado)??numeric(s.valor_bruto_informado),method:String(s.forma_pagamento_informada??'').trim()||null,legacy:['2023','2024'].includes(s.aba_origem)||s.valor_inicial_origem!=null||s.valor_final_origem!=null||(s.valor_historico_informado!=null&&s.valor_liquido_informado==null)};
}
const emptyTotals=()=>({count:0,gross:null,net:null,historical:null,initialRecorded:null,finalRecorded:null});
function add(group,s){const v=saleDisplay(s);group.initialRecorded=sum(group.initialRecorded,v.initial);group.finalRecorded=sum(group.finalRecorded,v.final);group.count++;group.gross=sum(group.gross,numeric(s.valor_bruto_informado));group.net=sum(group.net,numeric(s.valor_liquido_informado));group.historical=sum(group.historical,numeric(s.valor_historico_informado))}
function finish(group){return {...group,gross:cents(group.gross),net:cents(group.net),historical:cents(group.historical),initialRecorded:cents(group.initialRecorded),finalRecorded:cents(group.finalRecorded)}}
export function classifyHistoricalPayment(value){
 const s=normalizeClientName(value);
 if(!s)return 'unknown';
 if(/\b(?:charge|chargeback|estorno|contestad[oa])\b/.test(s))return 'disputed';
 if(/\b(?:distrato|cancelad[oa]|cancelou|cancelamento)\b/.test(s))return 'cancelled';
 if(/\b(?:isento|isenta|isentar)\b/.test(s))return 'exempt';
 if(/\b(?:nao pagou|nao pago|falta pagar|aguardando pagamento|vai pagar|cobrad[oa]|cobrei|cobrar)\b/.test(s))return 'pending';
 if(/^(?:pago|paga|pagou|quitad[oa])\b/.test(s)){
  if(/\b(?:entrada|parcial|pendencia|restante|sinal|falt[ao]|parcela)\b/.test(s))return 'partial';
  return 'paid';
 }
 return 'unknown';
}
export const occurrenceLabels={chargeback:'Chargeback',cashback:'Cashback',distrato:'Distrato / cancelamento',estorno:'Estorno'};
export function summarizeCommercial(directory=[],{year='todos'}={}){
 const products=new Map(),consultants=new Map(),years=new Map(),months=new Map(),totals=emptyTotals(),clients=new Set();
 let deals=0,receivables=0,received=null,pending=null,undated=0,legacyPaidHeader=0;
 const paymentStatuses={paid:0,partial:0,pending:0,disputed:0,cancelled:0,exempt:0,unknown:0};
 const insurance={count:0,received:null,other:null},supplementIds=new Set();
 const eventIds=new Set(),occurrenceRows=[],occurrences=Object.fromEntries(Object.keys(occurrenceLabels).map(k=>[k,{count:0,amount:null,reversed:null,withoutReversal:null,names:new Set()}]));
 const yearOf=v=>/^\d{4}-\d{2}-\d{2}/.test(String(v??''))?String(v).slice(0,4):'Sem data';
 const addMap=(map,l,s)=>{const k=key(l),v=map.get(k)||{label:label(l).toLocaleUpperCase('pt-BR'),...emptyTotals()};add(v,s);map.set(k,v)};
 for(const c of array(directory)){
  for(const s of array(c.vendas)){
   const d=String(s.data_origem??''),y=/^\d{4}-\d{2}-\d{2}/.test(d)?d.slice(0,4):'Sem data';
   addMap(years,y,s);
   if(year!=='todos'&&y!==year)continue;
   clients.add(c.id);add(totals,s);addMap(products,s.produto,s);addMap(consultants,s.consultor,s);if(s.pagamento_origem)legacyPaidHeader++;
   if(y==='Sem data')undated++;else addMap(months,d.slice(0,7),s);
  }
  for(const s of array(c.complementos)){
   if(s.tipo!=='seguro'||s.id==null||supplementIds.has(String(s.id)))continue;
   supplementIds.add(String(s.id));if(year!=='todos'&&yearOf(s.data)!==year)continue;
   insurance.count++;if(s.status==='Recebido')insurance.received=sum(insurance.received,numeric(s.valor));else insurance.other=sum(insurance.other,numeric(s.valor));
  }
  for(const item of array(c.situacoes)){if(year==='todos'||yearOf(item.data)===year)paymentStatuses[classifyHistoricalPayment(item.situacao)]++}
  for(const e of array(c.ocorrencias)){
   if(!occurrences[e.tipo]||e.id==null||eventIds.has(String(e.id)))continue;eventIds.add(String(e.id));
   const y=yearOf(e.data_evento);if(!years.has(key(y)))years.set(key(y),{label:y.toLocaleUpperCase('pt-BR'),...emptyTotals()});
   if(year!=='todos'&&y!==year)continue;
   const a=occurrences[e.tipo],v=numeric(e.valor);a.count++;a.amount=sum(a.amount,v);a.names.add(normalizeClientName(e.cliente)||c.id);
   if(e.revertido===true)a.reversed=sum(a.reversed,v);else a.withoutReversal=sum(a.withoutReversal,v);
   occurrenceRows.push({...e,clientId:c.id});
  }
  for(const d of array(c.negocios)){if(year==='todos'||String(d.data_fechamento??'').slice(0,4)===year)deals++}
  for(const r of array(c.receber)){
   const dt=String(r.pago_em||r.vencimento||'');if(year!=='todos'&&dt.slice(0,4)!==year)continue;
   receivables++;
   if(r.status==='pago'&&r.pago_em)received=sum(received,numeric(r.valor));else if(!['cancelado','cancelada','pago'].includes(r.status))pending=sum(pending,numeric(r.valor));
  }
 }
 const ordered=m=>[...m.values()].map(finish).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'pt-BR'));
 const financial=Object.fromEntries(Object.entries(occurrences).map(([k,v])=>[k,{count:v.count,amount:cents(v.amount),reversed:cents(v.reversed),withoutReversal:cents(v.withoutReversal),clients:v.names.size}]));
 return {...finish(totals),clientCount:clients.size,undated,deals,receivables,received:cents(received),pending:cents(pending),legacyPaidHeader,paymentStatuses,insurance:{count:insurance.count,received:cents(insurance.received),other:cents(insurance.other)},...financial,occurrenceRows:occurrenceRows.sort((a,b)=>String(b.data_evento||'').localeCompare(String(a.data_evento||''))),products:ordered(products),consultants:ordered(consultants),years:ordered(years),months:ordered(months).sort((a,b)=>a.label.localeCompare(b.label))};
}
const textFields=new Set(['data','produto','consultor','forma','origem']);
const amountFields=new Set(['bruto','liquido','valor']);
export function salePatch(values={}){
 const out={};
 for(const [k,v] of Object.entries(values)){
  if(textFields.has(k)){const s=String(v??'').trim();if(s.length>1000)throw Error('Texto muito longo.');if(k==='data'&&s&&!/^\d{4}-\d{2}-\d{2}$/.test(s))throw Error('Data inválida.');out[k]=s||null}
  else if(amountFields.has(k)){if(v==null||String(v).trim()===''){out[k]=null;continue}const n=Number(v);if(!Number.isFinite(n)||Math.abs(n)>1e10)throw Error('Valor inválido.');out[k]=Math.round(n*100)/100}
  else throw Error('Campo não editável: '+k);
 }
 return out;
}
export async function saveHistoricalCorrection(db,clientId,record,patch,reason){
 if(!clientId||!record?.expected||!reason||reason.trim().length<5)throw Error('Informe o motivo da correção.');
 const {data,error}=await db.rpc('infinitum_editar_historico',{p_cliente:clientId,p_aba:record.aba??null,p_ordem:record.ordem??null,p_expected:record.expected,p_patch:patch,p_motivo:reason.trim()});
 if(error||data?.ok!==true)throw Error(error?.message||'Alteração não confirmada.');
 return data;
}

export async function saveFinancialOccurrence(db,company,record){
 if(!company)throw Error('Empresa não identificada.');
 const name=String(record.cliente||'').trim(),tipo=record.tipo;
 if(!name||name.length>500||!Object.hasOwn(occurrenceLabels,tipo))throw Error('Informe cliente e tipo de ocorrência.');
 const raw=String(record.valor??'').trim(),value=raw===''?null:Number(raw);
 if(value!=null&&(!Number.isFinite(value)||value<0||value>1e10))throw Error('Valor inválido.');
 const dateOrNull=v=>{if(!v)return null;if(!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error('Data inválida.');return v};
 const payload={cliente:name,tipo,valor:value==null?null:Math.round(value*100)/100,produto:String(record.produto||'').trim()||null,consultor:String(record.consultor||'').trim()||null,forma:String(record.forma||'').trim()||null,data_venda:dateOrNull(record.data_venda),data_evento:dateOrNull(record.data_evento),revertido:record.revertido===true||record.revertido==='true'?true:record.revertido===false||record.revertido==='false'?false:null,observacao:String(record.observacao||'').trim()||null};
 const q=record.id?db.from('infinitum_ocorrencias_financeiras_v1').update(payload).eq('id',record.id).eq('empresa_id',company):db.from('infinitum_ocorrencias_financeiras_v1').insert({...payload,empresa_id:company});
 const {data,error}=await q.select('id').single();if(error||!data?.id)throw Error(error?.message||'Alteração não confirmada.');return data;
}
