import {judicialProfileFromProcess} from '../supabase/functions/_shared/judicial-profile.mjs';
// Adaptador isolado do INFINITUM para o Supabase principal do LexisPredict.
// Preserva as colunas judiciais e NÃO transforma uma exclusão de interface em DELETE físico.
const STATUS=new Set(['ativo','em_andamento','suspenso','encerrado','excluido']);
const CANONICAL={ativo:'EM ANDAMENTO',em_andamento:'EM ANDAMENTO',suspenso:'SUSPENSO',encerrado:'ENCERRADO',excluido:'EXCLUIDO'};
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const CNJ=/^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/;
const clean=x=>String(x??'').trim();
const usableClientName=x=>{const v=clean(x);return v&&!/^(cliente não identificado|cliente nao identificado|cliente não informado|sem nome)$/i.test(v)?v:''};
export function validDay(value){
 if(!DATE.test(clean(value)))return false;
 const d=new Date(value+'T12:00:00.000Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
export function normalizedCnj(value){
 const v=clean(value);
 if(CNJ.test(v))return v;
 const d=v.replace(/\D/g,'');
 if(!/^\d{20}$/.test(d))return null;
 return `${d.slice(0,7)}-${d.slice(7,9)}.${d.slice(9,13)}.${d.slice(13,14)}.${d.slice(14,16)}.${d.slice(16)}`;
}
export function attachHermesJudicialEvidence(processes=[],evidence=[]){
 const byId=new Map();
 const processById=new Map((Array.isArray(processes)?processes:[]).map(p=>[String(p.id),p]));
 for(const item of Array.isArray(evidence)?evidence:[]){
  const id=String(item?.processo_id??'');
  if(!id)continue;
  const process=processById.get(id);
  if(!process)continue;
  const expected=normalizedCnj(process.protocolo_ref||process.dados?.protocolo||process.dados?.numero_processo);
  const actual=normalizedCnj(item.process_number);
  if(expected&&actual&&expected!==actual)continue;
  if(!byId.has(id))byId.set(id,[]);
  byId.get(id).push({checked_at:item.checked_at,legal_aid:item.legal_aid,events:Array.isArray(item.events)?item.events:[]});
 }
 return processes.map(p=>({...p,hermesScans:byId.get(String(p.id))||[]}));
}
export function mapLexisProcess(row={}){
 const d=row.dados&&typeof row.dados==='object'&&!Array.isArray(row.dados)?row.dados:{};
 const raw=clean(row.protocolo_ref||d.protocolo||d.numero_processo);
 const status=clean(row.status_interno).toLowerCase().replace(/\s+/g,'_');
 return {
  id:row.id??null, empresa_id:row.empresa_id??null,
  process_number:normalizedCnj(raw)||raw||null,
  client_name:usableClientName(row.cliente)||usableClientName(d.cliente)||null,
  phone:row.telefone??d.telefone??null, email:row.email??null,
  cpf:row.cpf??null, tribunal:row.tribunal??d.tribunal??null,
  advogado:row.advogado??d.advogado??null, status:STATUS.has(status)?status:'outro', status_detail:row.status_interno??null,
  court_status:row.status??d.status??null, observacoes:row.observacoes??null,
  judicialProfile:judicialProfileFromProcess(row),
  last_attendance:row.ultimo_retorno??d.ultimoRetorno??null,
  next_attendance:row.proximo_retorno??null, next_deadline:row.proximo_prazo??null,
  last_responsible:row.atendido_por??d.atendido_por??null,
  updated_at:row.updated_at??null
 };
}
export function resolveCompanyAccess(profiles,authUserId){
 const matches=(profiles||[]).filter(x=>x.auth_user_id===authUserId&&x.empresa_id&&x.nome);
 return matches.length===1?matches[0]:null;
}
export function belongsToCompany(profile,row){
 return !!profile?.empresa_id&&!!row?.empresa_id&&profile.empresa_id===row.empresa_id;
}
export function portfolioUpdate(values={}){
 const allowed=['cliente','telefone','email','cpf','tribunal','advogado','observacoes','proximo_retorno','proximo_prazo','status_interno'];
 const out={};
 for(const field of allowed){
  if(!Object.prototype.hasOwnProperty.call(values,field))continue;
  const raw=values[field];
  if(field==='status_interno'){
   const value=clean(raw);
   if(!STATUS.has(value))throw new Error('Situação inválida: não altera o andamento judicial oficial.');
   out[field]=CANONICAL[value];continue;
  }
  if(field==='proximo_retorno'||field==='proximo_prazo'){
   if(raw&& !validDay(raw))throw new Error('Data do próximo atendimento inválida.');
   out[field]=raw||null;continue;
  }
  const v=clean(raw);
  const limit=field==='observacoes'?4000:field==='cliente'?180:field==='email'?160:140;
  if(v.length>limit)throw new Error('Campo '+field+' excede o limite.');
  out[field]=v||null;
 }
 if(Object.prototype.hasOwnProperty.call(out,'cliente')&&!out.cliente)throw new Error('O nome do cliente não pode ficar vazio.');
 return out;
}
export function dailyAttendanceSummary(rows=[],profiles=[]){
 const people=new Map((profiles||[]).map(p=>[p.auth_user_id,p.nome||'Responsável não informado']));
 const valid=(rows||[]).filter(r=>r?.categoria==='atendimento'&&validDay(String(r.data_realizacao||'').slice(0,10))&&r.responsavel_auth_user_id);
 const counts=new Map(),days=new Map();
 for(const r of valid){
  const k=r.responsavel_auth_user_id;
  counts.set(k,(counts.get(k)||0)+1);
  const d=String(r.data_realizacao).slice(0,10);days.set(d,(days.get(d)||0)+1);
 }
 return {total:valid.length,uniqueProcesses:new Set(valid.map(r=>r.processo_id).filter(x=>x!=null)).size,
  byUser:[...counts].map(([id,count])=>({id,name:people.get(id)||'Responsável não identificado',count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'pt-BR')),
  byDay:[...days].map(([day,count])=>({day,count})).sort((a,b)=>a.day.localeCompare(b.day))};
}
export const PROCESS_FIELDS='id,empresa_id,cliente,telefone,email,cpf,protocolo_ref,tribunal,advogado,status,status_interno,ultimo_retorno,proximo_retorno,proximo_prazo,atendido_por,observacoes,dados,updated_at,djen_ultimo_resumo,djen_ultima_data,djen_consultado_em,datajud_ultimo_nome,datajud_ultimo_movimento,datajud_consultado_em';
export function processSearchField(type){return type==='numero'?'protocolo_ref':type==='tribunal'?'tribunal':'cliente';}
export function likeTerm(value){
 // Usado em PostgREST ilike(coluna, valor). Não construir filtros `.or()` a partir de texto livre.
 return '%'+clean(value).replace(/[\\%_]/g,m=>'\\'+m).slice(0,100)+'%';
}

const searchText=value=>clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
const digits=value=>clean(value).replace(/\D/g,'');
export function filterPortfolioRows(rows=[],{query='',type='todos',status='todos',responsible='todos'}={}){
 const term=searchText(query),numeric=/^[\d\s().\-\/]+$/.test(term)?digits(term):'';
 return rows.filter(row=>{
  const situation=searchText(row.status_detail).replace(/\s+/g,'_')||row.status;
  if(status==='em_andamento'&&['encerrado','excluido'].includes(situation))return false;
  if(!['todos','em_andamento'].includes(status)&&situation!==status)return false;
  if(responsible==='sem_responsavel'&&clean(row.last_responsible))return false;
  if(!['todos','sem_responsavel'].includes(responsible)&&searchText(row.last_responsible)!==searchText(responsible))return false;
  if(!term)return true;
  const fields={cliente:[row.client_name],numero:[row.process_number],tribunal:[row.tribunal],advogado:[row.advogado],telefone:[row.phone],cpf:[row.cpf],email:[row.email],todos:[row.client_name,row.process_number,row.tribunal,row.advogado,row.phone,row.cpf,row.email]};
  const matches=(fields[type]||fields.todos).some(value=>searchText(value).includes(term));
  if(matches)return true;
  return !!numeric&&['todos','numero','telefone','cpf'].includes(type)&&
   (type==='todos'?[row.process_number,row.phone,row.cpf]:fields[type]).some(value=>digits(value).includes(numeric));
 });
}
export async function createPortfolioProcess(db,{profile,userId,values={},existingRows=[]}={}){
 if(!db?.from||!profile?.id||!profile?.empresa_id||!userId||profile.auth_user_id!==userId)
  throw new Error('Sessão sem vínculo autorizado com a empresa.');
 const number=normalizedCnj(values.protocolo_ref);
 if(!number||!/^[\d.\-\s]+$/.test(clean(values.protocolo_ref)))throw new Error('Informe um número CNJ de 20 dígitos.');
 const patch=portfolioUpdate({...values,cliente:values.cliente,status_interno:'em_andamento'});
 if(existingRows.some(row=>normalizedCnj(row.process_number||row.protocolo_ref)===number))throw new Error('Processo já cadastrado nesta empresa.');
 const previous=await db.from('processos').select('id').eq('empresa_id',profile.empresa_id).eq('protocolo_ref',number).limit(1);
 if(previous.error)throw new Error('Não foi possível verificar duplicidade: '+previous.error.message);
 if(previous.data?.length)throw new Error('Processo já cadastrado nesta empresa.');
 // O banco gera o ID e aplica RLS e unicidade. Não registramos movimentação judicial ou atendimento presumido.
 const row={...patch,empresa_id:profile.empresa_id,created_by:profile.id,protocolo_ref:number,dados:{cliente:patch.cliente,protocolo:number,statusManual:patch.status_interno}};
 const result=await db.from('processos').insert(row).select('id').single();
 if(result.error?.code==='23505')throw new Error('Processo já cadastrado nesta empresa ou identificação duplicada.');
 if(result.error||result.data?.id==null)throw new Error('Cadastro não confirmado: '+(result.error?.message||'banco não retornou identificação.'));
 return {id:result.data.id,process_number:number};
}
