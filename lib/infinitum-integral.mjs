export function validCnj(value){
 const s=String(value??'').trim();
 if(!/^[\d.\-\s]+$/.test(s))return null;
 const n=s.replace(/\D/g,'');if(n.length!==20)return null;
 if(BigInt(n.slice(0,7)+n.slice(9)+n.slice(7,9))%97n!==1n)return null;
 return n.slice(0,7)+'-'+n.slice(7,9)+'.'+n.slice(9,13)+'.'+n.slice(13,14)+'.'+n.slice(14,16)+'.'+n.slice(16);
}
export async function requestCnjCorrection(db,editing,newNumber,reason){
 const cnj=validCnj(newNumber),motivo=String(reason??'').trim();
 if(!cnj)throw Error('CNJ inválido. Confira os 20 dígitos e o dígito verificador.');
 if(motivo.length<5||motivo.length>1000)throw Error('Informe o motivo da correção.');
 const {data,error}=await db.rpc('infinitum_corrigir_cnj',{p_processo_id:editing.id,p_cnj_anterior:editing.process_number||'',p_cnj_novo:cnj,p_motivo:motivo});
 if(error||data?.ok!==true||!['aplicado','pendente_revisao','sem_alteracao'].includes(data.situacao))throw Error(error?.message||'Banco não confirmou a correção.');
 return data;
}

export const AREAS=['Clientes','Comercial','Financeiro','Administrativo','Jurídico','Oportunidades','Seguros','Riscos','Quitações','Equipe e metas','Resultados','Conferência','Arquivo','Outras fontes'];
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function areaForSheet(name){
 const n=norm(name);
 if(n.startsWith('arquivo'))return 'Arquivo';
 if(/charge|distrat|ocorrencia|eventos|risco/.test(n))return 'Riscos';
 if(/seguro/.test(n))return 'Seguros';
 if(/oportunidade|leads/.test(n))return 'Oportunidades';
 if(/quitacao/.test(n))return 'Quitações';
 if(/premiacao|meta/.test(n))return 'Equipe e metas';
 if(/financeiro|recebimento/.test(n))return 'Financeiro';
 if(/conferencia|base integrada|inconsistencia/.test(n))return 'Conferência';
 if(/resultado|painel/.test(n))return 'Resultados';
 if(/administrativo|^adm|acompanhamento|laudo/.test(n))return 'Administrativo';
 if(/juridico|audiencia/.test(n))return 'Jurídico';
 if(/venda|comercial|produto|^\d{4}$/.test(n))return 'Comercial';
 if(/cliente|cadastro/.test(n))return 'Clientes';
 return 'Outras fontes';
}
export function headerRow(name,rows){
 if(!rows.length)return 0;
 const n=norm(name);
 if(/resultado|painel|arquivo - ajuda/.test(n))return 0;
 const labels=/\b(cliente|clientes|nome|consultor|produto|data|valor|status|venda|protocolo|cpf|recebimento|ocorrencia|descricao|responsavel|solicitacao|tipo|area|vendedor|quantidade|pagamento|saldo|servico)\b/;
 let best=null,score=1;
 for(const row of rows.slice(0,20)){
  const s=row.celulas.filter(v=>typeof v==='string'&&labels.test(norm(v).replace(/[_-]/g,' '))&&v.length<70).length;
  if(s>score){best=row;score=s}
 }
 return best?.linha||0;
}
export function excelColumn(index){
 let i=index+1,s='';while(i>0){i--;s=String.fromCharCode(65+i%26)+s;i=Math.floor(i/26)}return s;
}
const cell=v=>v instanceof Date?(Number.isFinite(v.getTime())?v.toISOString():'#DATA_INVÁLIDA'):v==null?null:typeof v==='number'&&!Number.isFinite(v)?String(v):['number','string','boolean'].includes(typeof v)?v:String(v);
export function prepareWorkbook(sheets,arquivo,sha256){
 const manifesto=Object.create(null),linhas=[];
 for(const sheet of sheets){
  const aba=String(sheet.sheet),start=linhas.length;let colunas=0;
  for(const [i,row] of sheet.data.entries()){
   const celulas=row.map(cell);while(celulas.length&&(celulas.at(-1)===null||celulas.at(-1)===''))celulas.pop();
   if(!celulas.length)continue;
   colunas=Math.max(colunas,celulas.length);linhas.push({aba,linha:i+1,celulas});
  }
  const part=linhas.slice(start);
  manifesto[aba]={linhas:part.length,colunas,cabecalho:headerRow(aba,part)};
 }
 return validateSnapshot({schema:'infinitum-workbook-v1',arquivo,sha256,manifesto,total_linhas:linhas.length,linhas});
}
export function validateSnapshot(x){
 if(x?.schema!=='infinitum-workbook-v1'||typeof x.arquivo!=='string'||!x.arquivo.length||x.arquivo.length>250||!/^[a-f0-9]{64}$/.test(x.sha256||'')||!Array.isArray(x.linhas)||x.linhas.length<1||x.linhas.length>150000||x.total_linhas!==x.linhas.length||!x.manifesto||Array.isArray(x.manifesto)||typeof x.manifesto!=='object')throw Error('Pacote de importação inválido.');
 const counts=new Map(),seen=new Set(),samples=new Map(),widths=new Map();
 for(const r of x.linhas){
  if(!r||typeof r.aba!=='string'||!Object.hasOwn(x.manifesto,r.aba)||r.aba.length<1||r.aba.length>120||!Number.isInteger(r.linha)||r.linha<1||r.linha>1048576||!Array.isArray(r.celulas)||!r.celulas.length||r.celulas.length>16384||r.celulas.some(v=>v!==null&&!['string','number','boolean'].includes(typeof v)||typeof v==='number'&&!Number.isFinite(v))||new TextEncoder().encode(JSON.stringify(r.celulas)).length>240000)throw Error('Linha inválida no pacote.');
  const key=JSON.stringify([r.aba,r.linha]);if(seen.has(key))throw Error('Linha de origem repetida.');seen.add(key);
  counts.set(r.aba,(counts.get(r.aba)||0)+1);
  widths.set(r.aba,Math.max(widths.get(r.aba)||0,r.celulas.length));
  const s=samples.get(r.aba)||[];if(s.length<20){s.push(r);samples.set(r.aba,s)}
 }
 for(const [name,m] of Object.entries(x.manifesto)){
  if(!m||!Number.isInteger(m.linhas)||m.linhas!==(counts.get(name)||0)||m.colunas!==(widths.get(name)||0))throw Error('Contagem divergente na aba '+name);
  if(!Number.isInteger(m.cabecalho))m.cabecalho=headerRow(name,samples.get(name)||[]);
 }
 return x;
}
export async function importSnapshot(db,empresa,user,snapshot,onProgress=()=>{}){
 const x=validateSnapshot(snapshot);let found=await db.from('infinitum_planilha_lotes').select('id,criado_por,total_linhas').eq('empresa_id',empresa).eq('sha256',x.sha256).maybeSingle();
 if(found.error)throw Error(found.error.message);
 if(!found.data){
  found=await db.from('infinitum_planilha_lotes').insert({empresa_id:empresa,sha256:x.sha256,arquivo:x.arquivo,manifesto:x.manifesto,total_linhas:x.total_linhas,criado_por:user}).select('id,criado_por,total_linhas').single();
 }
 if(found.error||!found.data?.id)throw Error(found.error?.message||'Lote não confirmado.');
 const lote=found.data;
 if(lote.total_linhas!==x.total_linhas)throw Error('O arquivo já tem um lote com contagem diferente. Não será sobrescrito.');
 const pre=await db.from('infinitum_planilha_lotes_status').select('completo,linhas_importadas').eq('empresa_id',empresa).eq('id',lote.id).single();
 if(pre.error)throw Error(pre.error.message);
 if(pre.data.completo)return lote.id;
 if(lote.criado_por!==user)throw Error('A importação parcial deve ser retomada pelo responsável original.');
 for(let i=0;i<x.linhas.length;){
  const batch=[];let bytes=0;
  while(i<x.linhas.length&&batch.length<150){
   const r=x.linhas[i],item={lote_id:lote.id,empresa_id:empresa,aba:r.aba,linha:r.linha,celulas:r.celulas};
   const size=JSON.stringify(item).length*3;
   if(batch.length&&bytes+size>500000)break;
   batch.push(item);bytes+=size;i++;
  }
  const {error}=await db.from('infinitum_planilha_linhas').upsert(batch,{onConflict:'lote_id,aba,linha',ignoreDuplicates:true});
  if(error)throw Error('Importação parcial preservada. Reenvie o mesmo arquivo para retomar. '+error.message);
  onProgress(i,x.total_linhas);
 }
 const verified=await db.from('infinitum_planilha_lotes_status').select('completo,linhas_importadas').eq('empresa_id',empresa).eq('id',lote.id).single();
 if(verified.error||!verified.data?.completo)throw Error(verified.error?.message||'Contagem final divergente. A importação não foi marcada como completa.');
 return lote.id;
}
export function displayCell(v){if(v==null||v==='')return '—';if(typeof v==='boolean')return v?'Sim':'Não';if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?Z?$/.test(v))return v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4);return String(v)}
