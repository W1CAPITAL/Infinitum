// Consolidated view; source transactions are never deleted or combined into payments.
import {reconcileClientIdentities} from './infinitum-identity-resolution.mjs';
export const normalizeClientName=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const digits=v=>String(v??'').replace(/\D/g,'');
const documentKey=v=>{const n=digits(v);return n.length===11&&!/^(\d)\1{10}$/.test(n)?n:''};
const cnjKey=v=>{const n=digits(v);return n.length===20?n:''};
const text=v=>String(v??'').trim();
const nameUsable=v=>{const n=normalizeClientName(v);return n.includes(' ')&&!String(v).includes('/')&&!['cliente nao identificado','nome nao informado','sem nome'].includes(n)};
// Only remove recognizable case annotations, not arbitrary surname tokens.
export function canonicalClientName(value){
 let raw=text(value);
 raw=raw.replace(/\s+\(?\d{2}\)?\s+\d{4,5}[-\s]\d{4}(?:\s*\(.*)?\s*$/u,'');
 raw=raw.replace(/\s+-\s+(?:safra|aymor[ée]|santander|bradesco|banco pan|banco do brasil|itau|ita[úu]|bv|bmg|c6 bank|caixa|omni)(?:\s+-\s+.*)?$/iu,'');
 raw=raw.replace(/\s*\((?:entrada|pend[êe]ncia|revisional|limpa nome|laudo|bloqueio de conta|\d+\s+contratos?|safra|aymor[ée]|santander|bradesco|ita[úu]|banco pan|bmg|bv)\)\s*$/iu,'');
 return raw.trim();
}
const canonicalKey=v=>{const n=canonicalClientName(v);return nameUsable(n)?normalizeClientName(n):''};
const sameCompany=(r,company)=>r?.empresa_id===company;
const indexBy=(rows,key)=>{const m=new Map();for(const row of rows){const k=key(row);if(!k)continue;const a=m.get(k)||[];a.push(row);m.set(k,a)}return m};
const one=a=>a?.length===1?a[0]:null;
const productList=items=>[...new Map(items.map(text).filter(Boolean).map(v=>[normalizeClientName(v),v])).values()].sort((a,b)=>a.localeCompare(b,'pt-BR'));
function createEntry(company,id,cliente,historical=null){
 return {id,empresa_id:company,cliente:text(cliente)||'Cliente não identificado',historical_id:historical?.id??null,historical_ids:historical?.id!=null?[String(historical.id)]:[],aliasNames:[text(cliente)].filter(Boolean),identityReview:false,identityEvidence:[],banco:historical?.banco??null,protocolo:historical?.protocolo??null,tipo:historical?.tipo??'juridico',processos:[],vendas:[],quitacao:[],negocios:[],receber:[],ocorrencias:[],situacoes:[],complementos:[],bancos:[],produtos:[],vendas_count:0,processos_count:0,quitacao_count:0,ultima_venda:null};
}
export function recordsForClient(client,records=[]){
 const ids=new Set((client.historical_ids||[client.historical_id]).filter(Boolean).map(String));return records.filter(r=>sameCompany(r,client.empresa_id)&&ids.has(String(r.cliente_operacao_id)));
}
export function buildUnifiedDirectory({company,clients=[],sales=[],processes=[],deals=[],receivables=[],occurrences=[],statuses=[],identityLinks=[],supplements=[],decisions=[],quitacaoRecords=[]}={}){
 if(!company)return [];
 const hist=clients.filter(r=>sameCompany(r,company)&&r.id!=null),ps=processes.filter(r=>sameCompany(r,company)&&r.id!=null);
 const byId=new Map(),historicalIds=new Map(),processOwners=new Map(),dealOwners=new Map();
 for(const c of hist){const entry=createEntry(company,'h:'+c.id,c.cliente,c);byId.set(entry.id,entry);historicalIds.set(String(c.id),entry)}
 const histNames=indexBy(hist,c=>nameUsable(c.cliente)?normalizeClientName(c.cliente):'');
 const histCnjs=indexBy(hist,c=>cnjKey(c.protocolo));
 const processNames=indexBy(ps,p=>normalizeClientName(p.cliente));
 const docConflict=p=>new Set((processNames.get(normalizeClientName(p.cliente))||[]).map(x=>documentKey(x.cpf)).filter(Boolean)).size>1;
 const docGroups=indexBy(ps,p=>documentKey(p.cpf)&&nameUsable(p.cliente)?documentKey(p.cpf)+'|'+normalizeClientName(p.cliente):'');
 for(const p of ps){
  let historical=null,basis=p.vinculo||'sem_vinculo';
  // Server-provided association is authoritative; a null must not be overridden.
  if(Object.hasOwn(p,'cliente_operacao_id')){
   historical=p.cliente_operacao_id==null?null:historicalIds.get(String(p.cliente_operacao_id));
  }else{
   const byCnj=one(histCnjs.get(cnjKey(p.protocolo_ref)));
   const byName=nameUsable(p.cliente)&&!docConflict(p)?one(histNames.get(normalizeClientName(p.cliente))):null;
   if(byCnj&&byName&&byCnj.id!==byName.id)basis='divergente';
   else if(byCnj||byName){historical=historicalIds.get(String((byCnj||byName).id));basis=byCnj?'cnj_exato':'nome_exato'}
   else if(docConflict(p)||(histNames.get(normalizeClientName(p.cliente))||[]).length>1)basis='divergente';
  }
  let entry=historical;
  if(!entry){
   const doc=documentKey(p.cpf),group=doc&&nameUsable(p.cliente)?docGroups.get(doc+'|'+normalizeClientName(p.cliente)):null;
   // Stable process-only groups: never group by a name alone if no historical identity.
   const groupIds=(group||[p]).map(x=>String(x.id)).sort();
   const key='p:'+groupIds[0];entry=byId.get(key)||createEntry(company,key,p.cliente);
   byId.set(key,entry);
  }
  entry.processos.push({...p,vinculo:basis});processOwners.set(String(p.id),entry);
 }
 for(const s of sales){if(!sameCompany(s,company))continue;const entry=historicalIds.get(String(s.cliente_operacao_id));if(entry)entry.vendas.push(s)}
 // Recorded source links precede heuristic grouping; do not collapse contradictory CPFs or explicit divergence.
 for(const link of identityLinks){
  if(!sameCompany(link,company)||!link.evidencia)continue;
  const anchor=historicalIds.get(String(link.principal_id)),other=historicalIds.get(String(link.alias_id));
  if(!anchor||!other||anchor===other)continue;
  const procs=[...anchor.processos,...other.processos];const docs=new Set(procs.map(p=>documentKey(p.cpf)).filter(Boolean));
  if(docs.size>1||procs.some(p=>p.vinculo==='divergente'))continue;
  anchor.historical_ids.push(...other.historical_ids);anchor.aliasNames.push(...other.aliasNames);anchor.vendas.push(...other.vendas);
  anchor.identityEvidence.push({alias:other.cliente,evidencia:link.evidencia});
  for(const proc of other.processos){anchor.processos.push({...proc,vinculo:'fonte_documentada'});processOwners.set(String(proc.id),anchor)}
  for(const id of other.historical_ids)historicalIds.set(String(id),anchor);
  byId.delete(other.id);anchor.historical_ids=[...new Set(anchor.historical_ids)];anchor.aliasNames=[...new Set(anchor.aliasNames)];
 }
 // Reversible display grouping. A unique full historical name plus recognizable annotations
 // is only a candidate identity; conflicting documents or explicit divergence are never merged.
 const groups=indexBy([...byId.values()],c=>canonicalKey(c.cliente));
 for(const [key,group] of groups){
  if(key.split(' ').filter(x=>!['de','da','do','dos','das','e'].includes(x)).length<3||group.length<2)continue;
  const anchors=group.filter(c=>c.historical_id&&normalizeClientName(c.cliente)===key);
  if(anchors.length!==1)continue;
  const anchor=anchors[0],members=group.filter(c=>c===anchor||normalizeClientName(c.cliente)!==key);
  if(members.length<2||members.some(c=>c.processos.some(p=>p.vinculo==='divergente')))continue;
  const docs=new Set(members.flatMap(c=>c.processos.map(p=>documentKey(p.cpf))).filter(Boolean));
  if(docs.size>1)continue;
  anchor.identityReview=true;
  for(const other of members){
   if(other===anchor)continue;
   anchor.historical_ids.push(...other.historical_ids);
   anchor.aliasNames.push(...other.aliasNames);
   anchor.vendas.push(...other.vendas);
   anchor.identityEvidence.push(...other.identityEvidence);
   for(const proc of other.processos){anchor.processos.push({...proc,vinculo:'nome_normalizado'});processOwners.set(String(proc.id),anchor)}
   for(const id of other.historical_ids)historicalIds.set(String(id),anchor);
   byId.delete(other.id);
  }
  anchor.historical_ids=[...new Set(anchor.historical_ids)];anchor.aliasNames=[...new Set(anchor.aliasNames)];
 }
 const processCnjs=indexBy(ps,p=>cnjKey(p.protocolo_ref));
 const nameOwners=()=>indexBy([...byId.values()],c=>canonicalKey(c.cliente));
 function matchByName(name,doc){
  const k=canonicalKey(name);const c=k?one(nameOwners().get(k)):null;if(!c)return null;
  const known=new Set(c.processos.map(p=>documentKey(p.cpf)).filter(Boolean));
  if(known.size>1||(doc&&known.size&&!known.has(doc)))return null;
  return c;
 }
 for(const d of deals){if(!sameCompany(d,company)||d.id==null)continue;
  const doc=documentKey(d.cliente_doc),p=one(processCnjs.get(cnjKey(d.protocolo_cnj)));
  let entry=p&&((nameUsable(d.cliente_nome)&&normalizeClientName(d.cliente_nome)===normalizeClientName(p.cliente))||(doc&&doc===documentKey(p.cpf)))?processOwners.get(String(p.id)):null;
  let basis=entry?'cnj_exato':'nome_exato';if(!entry)entry=matchByName(d.cliente_nome,doc);
  if(!entry){const id='n:'+d.id;entry=createEntry(company,id,d.cliente_nome);byId.set(id,entry);basis='sem_vinculo'}
  entry.negocios.push({...d,vinculo:basis});dealOwners.set(String(d.id),entry);
 }
 for(const r of receivables){if(!sameCompany(r,company)||r.id==null)continue;
  let entry=r.negocio_id?dealOwners.get(String(r.negocio_id)):null;let basis=entry?'negocio_id':'nome_exato';
  if(!entry&&!r.negocio_id)entry=matchByName(r.cliente_nome,'');
  if(!entry){const id='f:'+r.id;entry=createEntry(company,id,r.cliente_nome);byId.set(id,entry);basis='sem_vinculo'}
  entry.receber.push({...r,vinculo:basis});
 }
 for(const s of statuses){if(!sameCompany(s,company))continue;const entry=historicalIds.get(String(s.cliente_operacao_id));if(entry)entry.situacoes.push(s)}
 const seenOccurrences=new Set();
 for(const event of occurrences){
  if(!sameCompany(event,company)||event.id==null||seenOccurrences.has(String(event.id)))continue;
  seenOccurrences.add(String(event.id));
  let entry=matchByName(event.cliente,'');
  if(!entry){
   const id='o:'+normalizeClientName(event.cliente);entry=byId.get(id)||createEntry(company,id,event.cliente);byId.set(id,entry);
  }
  entry.ocorrencias.push({...event,vinculo:entry.id.startsWith('o:')?'sem_vinculo':'nome_normalizado'});
 }
 // Associate supplemental records once using the exact stored identity or a unique full name.
 const supplementIndex=new Map();
 for(const c of byId.values()){
  for(const name of c.aliasNames||[c.cliente]){
   const k=canonicalKey(name);if(!k)continue;
   if(!supplementIndex.has(k))supplementIndex.set(k,new Set());
   supplementIndex.get(k).add(c);
  }
 }
 const seenSupplements=new Set();
 for(const s of supplements){
  if(!sameCompany(s,company)||s.id==null||seenSupplements.has(String(s.id)))continue;
  seenSupplements.add(String(s.id));let owner=s.cliente_operacao_id?historicalIds.get(String(s.cliente_operacao_id)):null;
  let basis=owner?'fonte_documentada':'nome_normalizado';
  const k=canonicalKey(s.cliente);
  if(!owner&&k&&k.split(' ').filter(x=>!['de','da','do','dos','das','e'].includes(x)).length>=3){
   const matches=supplementIndex.get(k);const candidate=matches?.size===1?[...matches][0]:null;
   if(candidate&&new Set(candidate.processos.map(p=>documentKey(p.cpf)).filter(Boolean)).size<=1&&!candidate.processos.some(p=>p.vinculo==='divergente'))owner=candidate;
  }
  if(!owner){
   const id='s:'+normalizeClientName(s.cliente);owner=byId.get(id)||createEntry(company,id,s.cliente);byId.set(id,owner);basis='sem_vinculo';
  }
  owner.complementos.push({...s,vinculo:basis});
 }
 reconcileClientIdentities(byId,{company,decisions,canonicalName:canonicalClientName});

  // Imported quitação evidence is attached only by an authorized client id,
  // a unique exact CPF, or a unique exact full name. Ambiguous records stay separate.
  const docOwners=new Map();
  for(const entry of byId.values()){
   const docs=new Set((entry.processos||[]).map(proc=>documentKey(proc.cpf)).filter(Boolean));
   // A ficha with multiple distinct documents is ambiguous; do not auto-attach
   // a financial record by CPF to a mixed-person record.
   if(docs.size!==1)continue;
   const doc=[...docs][0];
   if(!docOwners.has(doc))docOwners.set(doc,new Set());
   docOwners.get(doc).add(entry);
  }
  for(const record of quitacaoRecords){
   if(!sameCompany(record,company)||record.id==null)continue;
   let owner=null,basis='sem_vinculo';
   if(record.cliente_operacao_id){
    owner=[...byId.values()].find(c=>(c.historical_ids||[]).includes(String(record.cliente_operacao_id)))||null;
    if(owner)basis=record.link_method==='cpf_exato'?'cpf_exato':record.link_method==='nome_exato'?'nome_exato':'fonte_documentada';
   }
   const doc=documentKey(record.cpf);
   if(!owner&&doc){
    const matches=docOwners.get(doc);
    if(matches?.size===1){owner=[...matches][0];basis='cpf_exato'}
   }
   if(!owner&&record.cliente&&!doc){
    owner=matchByName(record.cliente,'');
    if(owner)basis='nome_exato';
   }
   if(!owner){
    const id='q:'+String(record.id);
    owner=byId.get(id)||createEntry(company,id,record.cliente);
    byId.set(id,owner);
    basis='sem_vinculo';
   }
   owner.quitacao.push({...record,vinculo:basis});
  }
 const bankFromName=v=>{const m=String(v??'').match(/\s+-\s+(Safra|Aymor[ée]|Santander|Bradesco|Banco Pan|Banco do Brasil|Ita[úu]|BV|BMG|C6 Bank|Caixa|Omni)(?:\s+-\s+.*)?$/iu);return m?.[1]||''};
 for(const c of byId.values()){
  c.bancos=productList([c.banco,...c.processos.map(p=>p.banco||bankFromName(p.cliente)),...c.complementos.map(s=>s.banco)]);
  c.vendas_count=c.vendas.length;c.processos_count=c.processos.length;c.quitacao_count=c.quitacao.length;
  c.produtos=productList([...c.vendas.map(s=>s.produto),...c.processos.map(p=>p.produtos),...c.negocios.map(n=>n.servico_nome),...c.complementos.filter(s=>s.tipo==='laudo').map(s=>s.produto)]);
  c.ultima_venda=c.vendas.map(s=>text(s.data_origem)).filter(d=>/^\d{4}-\d{2}-\d{2}/.test(d)).sort().at(-1)||null;
   c.quitacao.sort((a,b)=>text(b.data_venda||b.snapshot_at).localeCompare(text(a.data_venda||a.snapshot_at))||text(a.source_sheet).localeCompare(text(b.source_sheet))||Number(a.source_row||0)-Number(b.source_row||0));
  c.vendas.sort((a,b)=>text(b.data_origem).localeCompare(text(a.data_origem))||text(a.aba_origem).localeCompare(text(b.aba_origem))||Number(a.ordem_origem||0)-Number(b.ordem_origem||0));
 }
 return [...byId.values()].sort((a,b)=>a.cliente.localeCompare(b.cliente,'pt-BR')||a.id.localeCompare(b.id));
}
export const linkLabel=basis=>({cpf_exato:'CPF exato',nome_exato:'Nome exato · conferir identidade',nome_normalizado:'Nome completo sem anotação · conferir identidade',cnj_exato:'CNJ correspondente',fonte_documentada:'Vínculo pela fonte administrativa',negocio_id:'Negócio vinculado',divergente:'Identificação divergente · revisar',sem_vinculo:'Sem vínculo histórico'})[basis]||'Identificação não confirmada';
export function directoryMatches(c,term){
 const q=normalizeClientName(term);if(!q)return true;
 const n=digits(term),values=[c.cliente,...(c.aliasNames||[]),...c.produtos,...c.processos.map(p=>p.cliente),...c.processos.map(p=>p.protocolo_ref),...c.processos.map(p=>p.email),...(c.complementos||[]).map(s=>s.cliente),...(c.complementos||[]).map(s=>s.protocolo),...(c.complementos||[]).map(s=>s.telefone),...(c.quitacao||[]).flatMap(s=>[s.cliente,s.cpf,s.telefone,s.financeira,s.status_operacional,s.status_pagamento,s.source_sheet])];
 return values.some(v=>normalizeClientName(v).includes(q))||(/^[\d.\-\s]+$/.test(String(term))&&n.length>3&&(c.processos.some(p=>[p.protocolo_ref,p.cpf,p.telefone].some(v=>digits(v).includes(n)))||(c.complementos||[]).some(s=>digits(s.telefone).includes(n))||(c.quitacao||[]).some(s=>[s.cpf,s.telefone].some(v=>digits(v).includes(n)))));
}
export async function fetchDirectoryRows(db,table,columns,company,order=['id'],filter=null){
 if(!company)throw Error('Empresa não identificada.');
 const rows=[],size=250,max=30000;
 for(let offset=0;offset<max;offset+=size){
  let q=db.from(table).select(columns).eq('empresa_id',company);
  if(filter){const filters=Array.isArray(filter[0])?filter:[filter];for(const [k,v] of filters)q=q.eq(k,v)}
  for(const key of order)q=q.order(key,{ascending:true});
  const {data,error}=await q.range(offset,offset+size-1);
  if(error)throw Error(table+': '+error.message);
  const batch=data||[];rows.push(...batch);
  if(batch.length<size)return rows;
 }
 throw Error(table+': limite de segurança atingido, consulta não exibida como completa.');
}
export const SALES_COLUMNS='cliente_operacao_id,empresa_id,cliente,aba_origem,linha_origem,ordem_origem,data_origem,consultor,produto,forma_pagamento_informada,origem_venda,valor_bruto_informado,valor_liquido_informado,valor_historico_informado,registro_origem,produto_original,classificacao_produto,pagamento_origem,valor_inicial_origem,valor_final_origem,conferido_em';
export async function loadUnifiedDirectory(db,company){
 const results=await Promise.allSettled([
  fetchDirectoryRows(db,'clientes_operacao','id,empresa_id,cliente,tipo,banco,protocolo',company),
  fetchDirectoryRows(db,'infinitum_vendas_enriquecidas_v3',SALES_COLUMNS,company,['cliente_operacao_id','aba_origem','ordem_origem']),
  // Read the indexed base table: cliente_operacao_id is only present in the historical association view.
  // The existing directory builder resolves absent associations from same-company client evidence.
  fetchDirectoryRows(db,'processos','id,empresa_id,cliente,cpf,email,telefone,protocolo_ref,tribunal,advogado,status_interno,status,produtos,proximo_retorno,proximo_prazo,ultimo_retorno,observacoes,dados',company),
  fetchDirectoryRows(db,'crm_negocios','id,empresa_id,cliente_nome,cliente_doc,cliente_telefone,cliente_email,servico_id,servico_nome,status,valor_total,valor_entrada,protocolo_cnj,responsavel,origem,data_fechamento,next_follow_up,observacao',company),
  fetchDirectoryRows(db,'crm_receber','id,empresa_id,negocio_id,cliente_nome,descricao,valor,vencimento,status,pago_em,forma_pagamento,observacao',company),
  fetchDirectoryRows(db,'infinitum_ocorrencias_financeiras_v1','id,empresa_id,cliente,tipo,valor,produto,consultor,forma,data_venda,data_evento,revertido,observacao,origem',company),
  fetchDirectoryRows(db,'infinitum_status_financeiro_v2','cliente_operacao_id,empresa_id,cliente,aba_origem,ordem_origem,situacao,data,consultor',company,['cliente_operacao_id','aba_origem','ordem_origem']),
  fetchDirectoryRows(db,'infinitum_vinculos_identidade_v1','id,empresa_id,principal_id,alias_id,evidencia',company),
  fetchDirectoryRows(db,'infinitum_complementos_cliente_v1','id,empresa_id,cliente_operacao_id,cliente,aba_origem,tipo,data,valor,protocolo,banco,status,detalhe,telefone,consultor,produto',company),
  fetchDirectoryRows(db,'infinitum_decisoes_identidade_v1','id,empresa_id,principal_ref,alias_ref,decisao,motivo,created_at,revogado_em',company),
  fetchDirectoryRows(db,'infinitum_quitacao_registros_v1','id,empresa_id,cliente_operacao_id,cliente,cpf,telefone,source_file,source_sheet,source_row,record_type,data_venda,data_quitacao,snapshot_at,valor_venda,valor_homologacao,valor_final,valor_devedor,valor_estimado,valor_atual,valor_real,financeira,consultor,homologacao,status_operacional,status_pagamento,status_detalhe,ultimo_contato,proximo_retorno,tempo_espera,atraso,forma_pagamento,desconto,negociador,observacoes,link_method,payload',company,['source_sheet','source_row'])
 ]);
 // Do not create a misleading directory from partial identity or sales inputs.
 for(const i of [0,1,2,7,9])if(results[i].status==='rejected')throw results[i].reason;
 const [clients,sales,processRows,deals,receivables,occurrences,statuses,identityLinks,supplements,decisions,quitacaoRecords]=results.map(x=>x.status==='fulfilled'?x.value:[]);
 const processes=processRows.map(p=>({...p,
  cliente:text(p.cliente)||text(p.dados?.cliente),
  protocolo_ref:text(p.protocolo_ref)||text(p.dados?.protocolo)||text(p.dados?.numero_processo)
 }));
 return {directory:buildUnifiedDirectory({company,clients,sales,processes,deals,receivables,occurrences,statuses,identityLinks,supplements,decisions,quitacaoRecords}),warnings:results.slice(3).filter(x=>x.status==='rejected').map(x=>String(x.reason?.message||x.reason))};
}
