import {fetchDirectoryRows} from './infinitum-client-directory.mjs';
const arr=v=>Array.isArray(v)?v:[];
async function fetchConflictRows(db,company,refs){
 const rows=[],size=250,columns='id,empresa_id,client_ref,client_name,score,note,assessed_by,assessed_by_name,created_at';
 for(let offset=0;offset<30000;offset+=size){
  const {data,error}=await db.from('infinitum_avaliacoes_conflito').select(columns)
   .eq('empresa_id',company).in('client_ref',refs).order('created_at',{ascending:false}).range(offset,offset+size-1);
  if(error)throw Error('Avaliações de conflituosidade: '+error.message);
  const batch=data||[];rows.push(...batch);
  if(batch.length<size)return rows;
 }
 throw Error('Histórico de conflituosidade excedeu o limite de segurança.');
}
export async function loadClientStatementData(db,company,client){
 if(!company||client?.empresa_id!==company)throw Error('Ficha fora da empresa autorizada.');
 const data={processDetails:[],attendances:[],auditAttendance:[],hearings:[],history:[],scans:[],conflictHistory:[],courtValues:[],warnings:[]};
 const jobs=[];const add=(key,table,cols,order,filter,accept=()=>true)=>jobs.push({key,table,run:()=>fetchDirectoryRows(db,table,cols,company,order,filter).then(v=>v.filter(accept))});
 const clientRefs=[...new Set([client.id,...arr(client.processos).map(p=>p?.id==null?null:'p:'+String(p.id))].filter(v=>v!=null&&String(v).trim()).map(String))];
 if(clientRefs.length)jobs.push({key:'conflictHistory',table:'infinitum_avaliacoes_conflito',run:()=>fetchConflictRows(db,company,clientRefs)});
 for(const id of [...new Set((client.historical_ids||[client.historical_id]).filter(Boolean))])add('history','infinitum_historico_clientes_v1','cliente_operacao_id,empresa_id,aba_origem,ordem_origem,registro_origem',['aba_origem','ordem_origem'],['cliente_operacao_id',id]);
 if(client.id)add('conflictHistory','infinitum_avaliacoes_conflito','id,empresa_id,client_ref,client_name,score,note,assessed_by,assessed_by_name,created_at',['created_at'],['client_ref',String(client.id)]);
 for(const p of arr(client.processos)){
  const id=p.id,cnj=String(p.protocolo_ref||'').trim();if(id==null)continue;
  add('processDetails','processos','id,empresa_id,cliente,protocolo_ref,tribunal,orgao_julgador,classe_acao,parte_passiva,advogado,status_interno,status,data_distribuicao,ultima_movimentacao,ultimo_retorno,proximo_retorno,proximo_prazo,atendido_por,datajud_ultimo_nome,datajud_ultimo_movimento,datajud_consultado_em,datajud_last_ok,datajud_last_error,djen_ultima_data,djen_ultimo_resumo,djen_ultimo_link,djen_consultado_em,djen_last_ok,djen_last_error,observacoes',['id'],['id',id]);
  const taskCols='id,empresa_id,processo_id,protocolo_ref,titulo,descricao,categoria,data_realizacao,contato_cliente_confirmado,created_at,origem';
  add('attendances','tarefas_realizadas',taskCols,['id'],['processo_id',id]);
  add('hearings','audiencias_monitoradas','id,empresa_id,processo_id,data_evento,hora_local,tipo,modalidade,situacao,advogado,fonte,evidencia',['id'],['processo_id',id]);
  add('scans','hermes_portfolio_scans','empresa_id,processo_id,state,attempted_at,checked_at,datajud_ok,djen_ok,last_datajud_movement_at,last_djen_publication_at,last_court_movement_at,source_errors,events,findings,datajud_indexed_at,datajud_updated_at,tribunal_api_ok,tribunal_api_source,tribunal_api_checked_at',['processo_id'],['processo_id',id]);
  if(/^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/.test(cnj)){
   add('attendances','tarefas_realizadas',taskCols,['id'],['protocolo_ref',cnj],v=>v.processo_id==null||String(v.processo_id)===String(id));
   add('courtValues','carteira_valores','id,empresa_id,protocolo_ref,categoria,situacao,valor,fonte',['id'],['protocolo_ref',cnj]);
   for(const action of ['atendimento','whatsapp_atendimento_registrado','atendimento_whatsapp','atendimento_processual_whatsapp','tentativa_contato_email']){
    add('auditAttendance','auditoria_logs_app','id,empresa_id,action,protocolo_ref,user_nome,created_at,detalhes',['id'],[['protocolo_ref',cnj],['action',action]]);
   }
  }
 }
 // Limit concurrency to avoid a burst of requests for clients with many proceedings.
 for(let i=0;i<jobs.length;i+=6){
  const batch=jobs.slice(i,i+6),results=await Promise.allSettled(batch.map(j=>j.run()));
  results.forEach((r,j)=>{const x=batch[j];if(r.status==='fulfilled')data[x.key].push(...r.value);else data.warnings.push(x.table+': '+String(r.reason?.message||r.reason))});
 }
 for(const key of ['processDetails','attendances','auditAttendance','hearings','courtValues'])data[key]=[...new Map(data[key].map(x=>[String(x.id),x])).values()];
 data.attendances.sort((a,b)=>String(b.data_realizacao||b.created_at||'').localeCompare(String(a.data_realizacao||a.created_at||'')));
 const taskIds=new Set(data.attendances.map(x=>String(x.id)));data.auditAttendance=data.auditAttendance.filter(a=>!taskIds.has(String(a.detalhes?.tarefa_id||a.detalhes?.event_id||''))).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
 data.conflictHistory.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')));
  data.scans=[...new Map(data.scans.map(x=>[String(x.processo_id),x])).values()];
  data.warnings=[...new Set(data.warnings)];
 return data;
}
