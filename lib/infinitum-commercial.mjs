import {normalizeClientName} from './infinitum-client-directory.mjs';
export const safeCells=r=>Array.isArray(r?.celulas)?r.celulas:[];
const array=v=>Array.isArray(v)?v:[];
const numeric=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const sum=(a,b)=>b==null?a:(a??0)+b;
const cents=v=>v==null?null:Math.round(v*100)/100;
const label=v=>String(v??'').trim()||'Não informado';
const key=v=>normalizeClientName(label(v));
const emptyTotals=()=>({count:0,gross:null,net:null,historical:null});
function add(group,s){group.count++;group.gross=sum(group.gross,numeric(s.valor_bruto_informado));group.net=sum(group.net,numeric(s.valor_liquido_informado));group.historical=sum(group.historical,numeric(s.valor_historico_informado))}
function finish(group){return {...group,gross:cents(group.gross),net:cents(group.net),historical:cents(group.historical)}}
export function summarizeCommercial(directory=[],{year='todos'}={}){
 const products=new Map(),consultants=new Map(),years=new Map(),months=new Map(),totals=emptyTotals(),clients=new Set();
 let deals=0,receivables=0,received=null,pending=null,undated=0;
 const addMap=(map,l,s)=>{const k=key(l),v=map.get(k)||{label:label(l).toLocaleUpperCase('pt-BR'),...emptyTotals()};add(v,s);map.set(k,v)};
 for(const c of array(directory)){
  for(const s of array(c.vendas)){
   const d=String(s.data_origem??''),y=/^\d{4}-\d{2}-\d{2}/.test(d)?d.slice(0,4):'Sem data';
   addMap(years,y,s);
   if(year!=='todos'&&y!==year)continue;
   clients.add(c.id);add(totals,s);addMap(products,s.produto,s);addMap(consultants,s.consultor,s);
   if(y==='Sem data')undated++;else addMap(months,d.slice(0,7),s);
  }
  for(const d of array(c.negocios)){if(year==='todos'||String(d.data_fechamento??'').slice(0,4)===year)deals++}
  for(const r of array(c.receber)){
   const dt=String(r.pago_em||r.vencimento||'');if(year!=='todos'&&dt.slice(0,4)!==year)continue;
   receivables++;
   if(r.status==='pago'&&r.pago_em)received=sum(received,numeric(r.valor));else if(!['cancelado','cancelada','pago'].includes(r.status))pending=sum(pending,numeric(r.valor));
  }
 }
 const ordered=m=>[...m.values()].map(finish).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'pt-BR'));
 return {...finish(totals),clientCount:clients.size,undated,deals,receivables,received:cents(received),pending:cents(pending),products:ordered(products),consultants:ordered(consultants),years:ordered(years),months:ordered(months).sort((a,b)=>a.label.localeCompare(b.label))};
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
