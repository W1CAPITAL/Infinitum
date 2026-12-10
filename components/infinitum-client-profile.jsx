'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {Gavel,Edit3,Download} from 'lucide-react';
import {salePatch,saveHistoricalCorrection,summarizeCommercial,occurrenceLabels,classifyHistoricalPayment,saleDisplay} from '../lib/infinitum-commercial.mjs';
import {buildClientStatementPdf} from '../lib/executive-pdf.mjs';
import {loadClientStatementData} from '../lib/infinitum-client-statement.mjs';
import PortfolioDialog from './portfolio-dialog';
import HermesPortfolioReading from './hermes-portfolio-reading';
import InfinitumConflictRating from './infinitum-conflict-rating';
import {conflictLevel} from '../lib/infinitum-conflict-rating.mjs';
import {quitacaoStatus,quitacaoSummary} from '../lib/infinitum-quitacao.mjs';
import {saveIdentityDecision,revokeIdentityDecision} from '../lib/infinitum-identity-resolution.mjs';
import {displayCell} from '../lib/infinitum-integral.mjs';
import {fetchDirectoryRows,linkLabel,normalizeClientName} from '../lib/infinitum-client-directory.mjs';
const fmt=v=>Number(v||0).toLocaleString('pt-BR');
const money=v=>v==null?'—':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=v=>v?/^\d{4}-\d{2}-\d{2}/.test(String(v))?String(v).slice(0,10).split('-').reverse().join('/'):String(v):'—';
const unique=v=>[...new Set(v.map(x=>String(x??'').trim()).filter(Boolean))];
const TABS=[['resumo','Visão geral'],['conflito','Conflituosidade'],['processos','Processos'],['vendas','Vendas'],['quitacao','Quitação e acompanhamento'],['fluxos','Fluxos e procedimentos'],['produtos','Produtos e serviços'],['comercial','Comercial'],['financeiro','Financeiro'],['historico','Andamentos e histórico']];
function Fields({items,compact=false}){return <dl className="ii-detail">{items.filter(([,v])=>!compact||(v!=null&&v!==''&&v!=='—')).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{displayCell(value)}</dd></div>)}</dl>}
function Empty({children}){return <p className="inf-note">{children}</p>}
function SaleAmounts({totals}){
 const amounts=[['Valor inicial / bruto',totals.initialRecorded],['Valor final registrado',totals.finalRecorded]].filter(([,v])=>v!=null);
 return <div className="ii-sale-amounts">{amounts.map(([label,value])=><div key={label}><small>{label}</small><strong>{money(value)}</strong></div>)}</div>
}
function SaleFields({sale:s}){
 const a=saleDisplay(s);
 return <Fields compact items={[[a.legacy?'Valor inicial':'Valor bruto',a.initial==null?null:money(a.initial)],[a.legacy?'Valor histórico (final)':'Valor líquido',a.final==null?null:money(a.final)],['Forma de pagamento',a.method],['Cliente na origem',s.cliente],['Fonte',s.aba_origem],['Registro de pagamento',s.pagamento_origem?'LAUDO PAGO (controle de origem)':null]]}/>
}
function SaleOverview({sales,totals,onEdit}){
 return <article className="ii-profile-record ii-sale-overview" aria-label="Resumo de vendas e valores"><h3>Vendas e valores</h3>
 {sales.length?<><SaleAmounts totals={totals}/><div className="ii-sale-list">{sales.map((s,i)=><div className="ii-sale-item" key={s.cliente_operacao_id+':'+s.aba_origem+':'+s.ordem_origem+':'+i}><div className="ii-sale-heading"><div><strong>{s.produto||'Serviço sem categoria'}</strong><small>{date(s.data_origem)}{s.consultor?' · '+s.consultor:''}</small></div>{onEdit&&<button type="button" className="inf-btn" onClick={()=>onEdit(s)}><Edit3 size={14}/> Editar venda</button>}</div><SaleFields sale={s}/></div>)}</div><small className="ii-source-note">Valor final de 2023/2024 e líquido das demais vendas, contabilizados uma vez por lançamento. Situação do pagamento no controle financeiro abaixo.</small></>:<Empty>Nenhuma venda histórica associada.</Empty>}
 </article>
}
function ComplementaryRecords({records=[],title='Histórico administrativo e financeiro',types=null}){
 const list=records.filter(r=>!types||types.includes(r.tipo));if(!list.length)return null;
 const names={administrativo:'Administrativo',cobranca:'Cobrança jurídica',laudo:'Laudo',seguro:'Seguro e reembolso'};
 return <article className="ii-profile-record"><h3>{title}</h3><div className="ii-sale-list">{list.map(r=><div className="ii-sale-item" key={r.id}><div className="ii-sale-heading"><strong>{names[r.tipo]||r.tipo}{r.banco?' · '+r.banco:''}</strong>{r.valor!=null&&<strong>{money(r.valor)}</strong>}</div><Fields compact items={ [['Situação',r.status],['Data',r.data?date(r.data):null],['Protocolo',r.protocolo],['Detalhes',r.detalhe],['Consultor',r.consultor],['Fonte',r.aba_origem]] }/></div>)}</div></article>
}
function QuitacaoRecords({records=[]}){
 if(!records.length)return <article className="ii-profile-record"><h3>Quitação e acompanhamento</h3><Empty>Nenhum registro de quitação associado a esta ficha.</Empty></article>;
 const labels={kawan_tracking:'Acompanhamento KAWAN',legacy_tracking:'Acompanhamento histórico 2024',sales_quit:'Registro de venda / quitação',quitados:'Registro na aba Quitados',irreversivel:'Acompanhamento de apreensão'};
 return <article className="ii-profile-record ii-quitacao-records"><h3>Quitação e acompanhamento ({fmt(records.length)})</h3>
  <p className="ii-source-note">Os valores e situações abaixo foram transcritos das planilhas de origem. “Quitado informado” não significa conciliação bancária ou comprovante confirmado.</p>
  <div className="ii-sale-list">{records.map(r=>{const status=quitacaoStatus(r);return <div className="ii-sale-item" key={r.id}>
   <div className="ii-sale-heading"><div><strong>{labels[r.record_type]||'Registro de quitação'}</strong><small>{r.source_file} · {r.source_sheet} · linha {r.source_row} · {r.snapshot_at?date(r.snapshot_at):date(r.data_venda)}</small></div><strong>{status.label}</strong></div>
   <Fields compact items={[
    ['Status na fonte',r.status_detalhe||r.status_operacional],
    ['Status de pagamento informado',r.status_pagamento],
    ['Data da venda',date(r.data_venda)],
    ['Data de quitação informada',date(r.data_quitacao)],
    ['Valor da venda',money(r.valor_venda)],
    ['Valor homologado',money(r.valor_homologacao)],
    ['Valor final',money(r.valor_final)],
    ['Saldo devedor',money(r.valor_devedor)],
    ['Valor estimado',money(r.valor_estimado)],
    ['Valor atual',money(r.valor_atual)],
    ['Valor real',money(r.valor_real)],
    ['Financeira',r.financeira],
    ['Consultor',r.consultor],
    ['Homologação',r.homologacao],
    ['Último contato',date(r.ultimo_contato)],
    ['Próximo retorno',date(r.proximo_retorno)],
    ['Tempo de espera',r.tempo_espera],
    ['Atraso',r.atraso],
    ['Forma de pagamento',r.forma_pagamento],
    ['Desconto',r.desconto],
    ['Negociador / assessoria',r.negociador],
    ['Observações',r.observacoes],
    ['Vínculo com o cliente',linkLabel(r.vinculo)]
   ]}/>
   {status.reportedPaid&&<small className="ii-source-note">Quitação declarada na planilha. Não há confirmação bancária vinculada neste registro.</small>}
  </div>})}</div>
 </article>;
}
function WorkflowRecords({records=[],loading=false,error='',short=false,onFull}){
 return <article className="ii-profile-record ii-workflow-records"><div className="ii-sale-heading"><h3>Fluxos e procedimentos</h3><strong>{fmt(records.length)} cartão(ões)</strong></div>
  {loading?<Empty>Carregando cartões vinculados ao cliente…</Empty>:error?<Empty>Não foi possível carregar os fluxos: {error}</Empty>:!records.length?<Empty>Nenhum cartão de fluxo foi vinculado a esta ficha. Os cartões só aparecem aqui quando associados explicitamente ao cliente no quadro de fluxos.</Empty>:
   <div className="ii-sale-list">{records.slice(0,short?3:records.length).map(card=><div className="ii-sale-item" key={card.id}>
    <div className="ii-sale-heading"><div><strong>{card.title}</strong><small>{card.flow_name||'Fluxo'} · {card.stage_name||card.stage||'Etapa não informada'}</small></div><strong>{card.priority||'normal'}</strong></div>
    <Fields compact items={[
     ['Responsável',card.assigned_to],
     ['Tipo',card.card_type],
     ['Prazo',card.due_on?date(card.due_on):null],
     ['Descrição',card.description],
     ['Atualizado em',date(card.updated_at)]
    ]}/>
   </div>)}</div>}
  {short&&records.length>0&&onFull&&<button type="button" className="inf-btn" onClick={onFull}>Ver todos os cartões</button>}
  <Link className="inf-btn" href="/fluxos">Abrir quadro de fluxos</Link>
 </article>;
}
function ActivityHistory({details,loading,short=false,onFull}){
 const attendance=details?.attendances||[],audit=details?.auditAttendance||[],processes=details?.processDetails||[],hearings=details?.hearings||[];
 const entries=[...attendance.map(a=>({id:a.id,date:a.data_realizacao||a.created_at,title:a.titulo||'Atendimento',cnj:a.protocolo_ref,detail:a.descricao,source:a.origem,confirmed:a.contato_cliente_confirmado})),...audit.map(a=>({id:a.id,date:a.created_at,title:a.detalhes?.titulo||a.action,cnj:a.protocolo_ref,detail:a.detalhes?.descricao||a.detalhes?.resumo,source:'Auditoria do CRM'}))].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 return <article className="ii-profile-record"><h3>Atendimentos e andamento</h3>{loading?<p className="inf-note">Consultando histórico da carteira…</p>:<><p>{fmt(entries.length)} atendimentos/atividades registrados · {fmt(hearings.length)} audiências cadastradas</p>{entries.slice(0,short?3:entries.length).map(a=><div className="ii-sale-item" key={a.id}><strong>{a.title}</strong><Fields compact items={ [['Data',date(a.date)],['Processo',a.cnj],['Descrição',a.detail],['Contato confirmado',a.confirmed==null?null:a.confirmed?'Sim':'Não'],['Origem',a.source]] }/></div>)}{processes.filter(x=>x.observacoes||x.datajud_ultimo_nome||x.djen_ultimo_resumo).map(x=><div className="ii-sale-item" key={x.id}><strong>{x.protocolo_ref||'Processo'}</strong><Fields compact items={ [['Observações',x.observacoes],['Último movimento DataJud',x.datajud_ultimo_nome],['Última publicação DJEN',x.djen_ultimo_resumo]] }/></div>)}{!short&&hearings.map(h=><div className="ii-sale-item" key={h.id}><strong>Audiência</strong><Fields compact items={ [['Data',date(h.data_evento)],['Hora',h.hora_local],['Situação',h.situacao],['Modalidade',h.modalidade],['Fonte',h.fonte]] }/></div>)}{short&&onFull&&<button type="button" className="inf-btn" onClick={onFull}>Ver histórico completo</button>}</>}</article>
}
function FinancialHistory({events,statuses,paymentLabel}){
 return <article className="ii-profile-record"><h3>Situação financeira e ocorrências</h3>{!events.length&&!statuses.length?<Empty>Nenhum registro de ocorrência ou situação histórica disponível para esta ficha.</Empty>:<div className="ii-sale-list">{events.map(e=><div className="ii-sale-item" key={e.id}><strong>{occurrenceLabels[e.tipo]||e.tipo} · {money(e.valor)}</strong><p>{date(e.data_evento)} · {e.produto||'Produto não informado'} · {e.origem||'Registro manual'}</p>{e.tipo==='chargeback'&&<p>{e.revertido===true?'Reversão registrada':e.revertido===false?'Não revertido':'Reversão não informada'}</p>}<small>{linkLabel(e.vinculo)}</small></div>)}{statuses.map((s,i)=><div className="ii-sale-item" key={s.cliente_operacao_id+':'+s.aba_origem+':'+s.ordem_origem+':'+i}><strong>{paymentLabel[classifyHistoricalPayment(s.situacao)]}</strong><p>{s.situacao} · {date(s.data)} · {s.aba_origem}</p></div>)}</div>}<small className="ii-source-note">Situação registrada no controle financeiro de origem.</small></article>
}
function SaleRows({sales,onEdit}){return <div className="ii-table-wrap"><table className="ii-table"><thead><tr>{['Data','Produto','Consultor','Inicial / bruto','Final registrado','Forma de pagamento','Origem',...(onEdit?['Ação']:[])].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>{sales.map((s,i)=><tr key={s.aba_origem+':'+s.ordem_origem+':'+i}><td>{date(s.data_origem)}</td><td>{displayCell(s.produto)}</td><td>{displayCell(s.consultor)}</td><td>{money(saleDisplay(s).initial)}</td><td>{money(saleDisplay(s).final)}</td><td>{displayCell(s.forma_pagamento_informada)}</td><td>{s.aba_origem}</td>{onEdit&&<td><button type="button" className="inf-btn" onClick={()=>onEdit(s)}><Edit3 size={14}/> Editar</button></td>}</tr>)}</tbody></table></div>}
function IdentityReview({client,db,company,admin,onChanged,onOpenRelated}){
 const candidates=client.identityCandidates||[],decisions=client.identityDecisions||[];
 const [action,setAction]=useState(null),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 function select(candidate,kind){setAction({candidate,kind});setReason('');setMessage('')}
 async function submit(e){e.preventDefault();if(!admin||!action||busy)return;setBusy(true);setMessage('');try{
  if(action.kind==='revogar')await revokeIdentityDecision(db,company,action.candidate.id,reason);
  else{
   const c=action.candidate;
   if(action.kind==='vincular'&&c.blocked)throw Error('Documentos divergentes: corrija a origem antes de unificar.');
   const otherIsMain=c.ref?.startsWith('h:')&&(!client.identityRef?.startsWith('h:')||c.cliente.trim().split(/\s+/).length>client.cliente.trim().split(/\s+/).length);
   await saveIdentityDecision(db,company,otherIsMain?c.ref:client.identityRef,otherIsMain?client.identityRef:c.ref,action.kind,reason);
  }
  setAction(null);setReason('');setMessage('Decisão registrada. Atualizando a ficha.');onChanged?.()
 }catch(e){setMessage(e.message)}finally{setBusy(false)}}
 if(!candidates.length&&!decisions.length&&!message)return null;
 return <article className="ii-profile-record ii-identity-review"><div className="ii-identity-head"><h3>Unificação de cadastros</h3><span>{fmt(candidates.length)} correspondência(s) para revisar</span></div>
 {candidates.length>0&&<p className="ii-source-note">Compare as fontes antes de unir os cadastros. A unificação reúne os lançamentos sem apagar os originais.</p>}
 {candidates.map(c=><div className="ii-identity-item" key={c.id}><div><strong>{c.cliente}</strong><p>{c.basis} · {fmt(c.processos)} processo(s) · {fmt(c.vendas)} venda(s) · {fmt(c.complementos)} registro(s) complementar(es)</p>{c.blocked&&<small className="ii-identity-conflict">Documentos divergentes — unificação bloqueada</small>}</div><div className="ii-identity-actions"><button type="button" className="inf-btn" onClick={()=>onOpenRelated?.(c.id)}>Abrir ficha</button>{admin&&client.identityRef&&c.ref&&<><button type="button" className="inf-btn primary" disabled={busy||c.blocked} onClick={()=>select(c,'vincular')}>Vincular</button><button type="button" className="inf-btn" disabled={busy} onClick={()=>select(c,'separar')}>Manter separados</button></>}</div></div>)}
 {decisions.length>0&&<details className="ii-source-details"><summary>Decisões registradas ({decisions.length})</summary>{decisions.map(d=><div className="ii-identity-item" key={d.id}><div><strong>{d.decisao==='vincular'?'Vínculo registrado':'Cadastros mantidos separados'}</strong><p>{d.motivo}</p>{!d.applied&&<small className="ii-identity-conflict">Decisão não aplicada: verifique os documentos ou outras decisões.</small>}</div>{admin&&<button type="button" className="inf-btn" disabled={busy} onClick={()=>select(d,'revogar')}>Desfazer decisão</button>}</div>)}</details>}
 {action&&<form onSubmit={submit} className="ii-identity-confirm"><strong>{action.kind==='revogar'?'Desfazer decisão':action.kind==='vincular'?'Confirmar mesma pessoa':'Confirmar pessoas distintas'}</strong>{action.kind!=='revogar'&&<p>{client.cliente} — {action.candidate.cliente}</p>}<label>Motivo / fonte da conferência<textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={8} maxLength={1000} required placeholder={action.kind==='vincular'?'Ex.: documento ou contrato conferido':'Descreva a identificação divergente ou correção'}/></label><div className="ii-identity-actions"><button className="inf-btn primary" disabled={busy||reason.trim().length<8} type="submit">{busy?'Registrando…':'Confirmar decisão'}</button><button className="inf-btn" type="button" disabled={busy} onClick={()=>setAction(null)}>Cancelar</button></div></form>}
 {message&&<p role="status" className="inf-note">{message}</p>}
 </article>
}
export default function InfinitumClientProfile({client,db,company,admin=false,warnings=[],onChanged,onManage,onOpenRelated,onClose}){
 const [tab,setTab]=useState('resumo'),[history,setHistory]=useState([]),[details,setDetails]=useState(null),[busy,setBusy]=useState(true),[errors,setErrors]=useState([]);
 const [edit,setEdit]=useState(null),[values,setValues]=useState({}),[reason,setReason]=useState(''),[saving,setSaving]=useState(false),[feedback,setFeedback]=useState('');
 const [exporting,setExporting]=useState(false),[workflowCards,setWorkflowCards]=useState([]),[workflowBusy,setWorkflowBusy]=useState(false),[workflowError,setWorkflowError]=useState('');
 async function exportStatement(process=null){if(exporting)return;if(workflowBusy){setFeedback('Aguarde o carregamento dos cartões de fluxo antes de exportar o PDF.');return}setExporting(true);setFeedback('');try{const scope=process?{...client,processos:[process]}:client;const data=await loadClientStatementData(db,company,scope);data.workflowCards=workflowCards;data.warnings=[...new Set([...warnings,...data.warnings,...(process?['Vendas e pagamentos pertencem à ficha do cliente e não necessariamente ao CNJ selecionado.']:[]),...(workflowError?['Fluxos e procedimentos: '+workflowError]:[])])];const bytes=buildClientStatementPdf(scope,data);const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download='infinitum-extrato-'+(process?String(process.protocolo_ref||process.id).replace(/[^a-z0-9-]/gi,'-'):normalizeClientName(client.cliente).replace(/[^a-z0-9]+/g,'-'))+'.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setFeedback(data.warnings.length?'PDF gerado com ressalvas de cobertura descritas no documento.':'Extrato PDF gerado.')}catch(e){setFeedback('Não foi possível gerar o extrato: '+e.message)}finally{setExporting(false)}}
 function startEdit(kind,r){if(!admin||!client.historical_id)return;setFeedback('');setReason('');if(kind==='cadastro'){const expected={cliente:client.cliente,banco:client.banco??null};setEdit({kind,expected,clientId:client.historical_id});setValues(expected)}else{const expected=r.registro_origem;if(!expected||typeof expected!=='object'){setFeedback('Registro original ainda não disponível. Atualize a ficha.');return}setEdit({kind,aba:r.aba_origem,ordem:r.ordem_origem,expected,clientId:r.cliente_operacao_id||client.historical_id});const fields=kind==='venda'?Object.fromEntries(['data','produto','consultor','bruto','liquido','valor','forma','origem'].map(k=>[k,expected[k]??({produto:r.produto,forma:r.forma_pagamento_informada,bruto:r.valor_inicial_origem,valor:r.valor_final_origem}[k]??'')])):Object.fromEntries(Object.entries(expected).filter(([k])=>!['linha','id_origem'].includes(k)));setValues(fields)}}
 async function saveEdit(e){e.preventDefault();if(!edit||saving||!admin)return;setSaving(true);setFeedback('');try{let patch;if(edit.kind==='cadastro')patch={cliente:String(values.cliente||'').trim(),banco:String(values.banco||'').trim()||null};else if(edit.kind==='venda')patch=salePatch(values);else{patch={};for(const [k,v] of Object.entries(values)){const old=edit.expected[k];if(['bruto','liquido','valor','data','produto','consultor','forma','origem'].includes(k))Object.assign(patch,salePatch({[k]:v}));else if(typeof old==='number'){if(String(v).trim()===''||!Number.isFinite(Number(v)))throw Error('Número inválido: '+k);patch[k]=Number(v)}else if(typeof old==='boolean')patch[k]=v===true||v==='true';else if(old!==null&&typeof old==='object')patch[k]=typeof v==='string'?JSON.parse(v):v;else patch[k]=String(v??'').trim()||null}}
 await saveHistoricalCorrection(db,edit.clientId||client.historical_id,edit,patch,reason);setEdit(null);setFeedback('Alteração salva e auditada.');onChanged?.()}catch(e){setFeedback(e.message)}finally{setSaving(false)}}
 useEffect(()=>{let live=true;setBusy(true);setHistory([]);setDetails(null);setErrors([]);loadClientStatementData(db,company,client).then(data=>{if(live){setDetails(data);setHistory(data.history||[]);setErrors(data.warnings||[])}}).catch(e=>{if(live)setErrors([e.message])}).finally(()=>{if(live)setBusy(false)});return()=>{live=false}},[db,company,client]);
 const workflowClientIds=useMemo(()=>[...new Set((client.historical_ids||[client.historical_id]).filter(Boolean).map(String))],[client]);
 useEffect(()=>{
  let live=true;setWorkflowBusy(true);setWorkflowError('');setWorkflowCards([]);
  if(!workflowClientIds.length){setWorkflowBusy(false);return()=>{live=false}}
  async function loadWorkflowCards(){
   try{
    const rows=[],pageSize=250,maxRows=10000;
    for(let offset=0;offset<maxRows;offset+=pageSize){
     const result=await db.from('office_workflow_cards')
      .select('id,title,description,stage,stage_id,flow_id,priority,card_type,due_on,assigned_to,cliente_operacao_id,updated_at,created_at')
      .in('cliente_operacao_id',workflowClientIds)
      .order('updated_at',{ascending:false}).order('id',{ascending:true})
      .range(offset,offset+pageSize-1);
     if(result.error)throw result.error;
     const batch=result.data||[];rows.push(...batch);
     if(batch.length<pageSize)break;
     if(offset+pageSize>=maxRows)throw Error('A ficha excede o limite de segurança de 10.000 cartões vinculados; o histórico não foi apresentado como completo.');
    }
    const flowIds=[...new Set(rows.map(x=>x.flow_id).filter(Boolean))],stageIds=[...new Set(rows.map(x=>x.stage_id).filter(Boolean))];
    const [flowResult,stageResult]=await Promise.all([
     flowIds.length?db.from('office_workflow_flows').select('id,name').in('id',flowIds):Promise.resolve({data:[],error:null}),
     stageIds.length?db.from('office_workflow_stages').select('id,name,stage_key').in('id',stageIds):Promise.resolve({data:[],error:null})
    ]);
    if(flowResult.error)throw flowResult.error;
    if(stageResult.error)throw stageResult.error;
    const flows=new Map((flowResult.data||[]).map(x=>[String(x.id),x.name]));
    const stages=new Map((stageResult.data||[]).map(x=>[String(x.id),x]));
    if(live)setWorkflowCards(rows.map(x=>({...x,flow_name:flows.get(String(x.flow_id))||'Fluxo',stage_name:stages.get(String(x.stage_id))?.name||x.stage})));
   }catch(e){if(live)setWorkflowError(String(e?.message||e))}
   finally{if(live)setWorkflowBusy(false)}
  }
  loadWorkflowCards();
  return()=>{live=false};
 },[db,workflowClientIds]);
 const contact=useMemo(()=>({phones:unique([...client.processos.map(p=>p.telefone),...(client.complementos||[]).map(s=>s.telefone),...(client.negocios||[]).map(n=>n.cliente_telefone)]),emails:unique([...client.processos.map(p=>p.email),...(client.negocios||[]).map(n=>n.cliente_email)]),docs:unique([...client.processos.map(p=>p.cpf),...(client.negocios||[]).map(n=>n.cliente_doc)])}),[client]);
 const products=useMemo(()=>{const items=new Map();const add=(name,origin)=>{if(Array.isArray(name)){name.forEach(v=>add(v,origin));return}if(typeof name!=='string'||!name.trim())return;const key=normalizeClientName(name);if(!key)return;const v=items.get(key)||{name:name.trim(),origins:new Set()};v.origins.add(origin);items.set(key,v)};client.vendas.forEach(v=>add(v.produto,'Venda histórica'));client.processos.forEach(p=>add(p.produtos,'Cadastro processual'));client.negocios.forEach(n=>add(n.servico_nome,'Negócio comercial'));history.forEach(h=>{add(h.registro_origem?.produto,h.aba_origem);add(h.registro_origem?.produtos,h.aba_origem)});return [...items.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))},[client,history]);
 const saleSummary=useMemo(()=>summarizeCommercial([client]),[client]);
  const quitacaoRecords=client.quitacao||[];
  const quitacaoStats=quitacaoSummary(quitacaoRecords);
  const conflictHistory=details?.conflictHistory||[];
  const currentConflict=conflictHistory[0]||null;
  const currentConflictLevel=currentConflict?.score==null?null:conflictLevel(currentConflict.score);
  async function refreshStatementDetails(){
   const data=await loadClientStatementData(db,company,client);
   setDetails(data);setHistory(data.history||[]);setErrors(data.warnings||[]);
  }
 const ambiguous=client.identityReview||client.processos.some(p=>['nome_exato','nome_normalizado','divergente'].includes(p.vinculo));
 const financialEvents=client.ocorrencias||[],paymentStatuses=client.situacoes||[],supplements=client.complementos||[];
 const bankNames=unique((client.bancos?.length?client.bancos:[client.banco]).flatMap(v=>String(v||'').split(' / ')));
 const paymentLabel={paid:'Pago informado',partial:'Pagamento parcial informado',pending:'Cobrança ou pendência informada',disputed:'Contestação informada',cancelled:'Cancelamento informado',exempt:'Isenção informada',unknown:'Situação a conferir'};
 return <PortfolioDialog title={client.cliente} onClose={onClose} busy={saving||exporting} notice={feedback} dialogClassName="ii-profile-dialog"><div className="ii-profile">
  <section className="ii-profile-hero"><div className="ii-profile-export"><button type="button" className="inf-btn primary" disabled={exporting||saving||workflowBusy} onClick={()=>exportStatement()}><Download size={16}/> {exporting?'Consultando fontes…':'Extrato completo em PDF'}</button></div><p><strong>Ficha 360°</strong> · Cadastro, comercial e jurídico integrados</p><button type="button" className="ii-conflict-hero" onClick={()=>setTab('conflito')} title="Abrir a classificação contextual de conflituosidade">{currentConflictLevel?currentConflictLevel.emoji+' Conflituosidade '+currentConflict.score+'% · '+currentConflictLevel.label:'Conflituosidade · Não avaliada'}</button>{(ambiguous||client.identityEvidence?.length>0||client.aliasNames?.length>1)&&<details className="ii-source-details"><summary>Vínculos e fontes do cadastro ({client.aliasNames?.length||1})</summary>{(client.aliasNames||[]).map(n=><p key={n}>{n}</p>)}{(client.identityEvidence||[]).map((e,i)=><p key={i}><strong>{e.alias}:</strong> {e.evidencia}</p>)}{ambiguous&&<small>Vínculos por nome completo ou anotação de origem não substituem a validação documental. Revise antes de compartilhar dados de pessoas diferentes.</small>}</details>}{warnings.length>0&&<p className="ii-profile-warning">Fontes comerciais ou financeiras indisponíveis: {warnings.join(' · ')}</p>}</section>
  <div className="ii-profile-kpis">{[['processos','Processos',client.processos_count],['vendas','Vendas originais',client.vendas_count],['quitacao','Registros de quitação',client.quitacao_count||0],['fluxos','Cartões em fluxos',workflowCards.length],['produtos','Produtos',products.length],['comercial','Negócios',client.negocios.length],['financeiro','Contas',client.receber.length],['financeiro','Ocorrências',financialEvents.length],['historico','Registros complementares',supplements.length]].map(([key,label,count])=><button key={label} type="button" onClick={()=>{setTab(key);setEdit(null)}}><strong>{fmt(count)}</strong><small>{label}</small></button>)}</div>
  <div className="ii-profile-select"><label>Informações da ficha <select value={tab} onChange={e=>{setTab(e.target.value);setEdit(null)}}>{TABS.map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label></div>
  {edit&&<form className="ii-profile-record ii-edit-form" onSubmit={saveEdit}><h3>{edit.kind==='cadastro'?'Editar cadastro':edit.kind==='venda'?'Editar venda':'Editar histórico'}</h3><p className="inf-note">O registro anterior será preservado no histórico de auditoria. Alterar o nome pode modificar correspondências por nome.</p><div className="inf-fields">{Object.entries(values).map(([k,v])=>{const captions={cliente:'Nome',banco:'Banco',data:'Data',produto:'Produto',consultor:'Consultor',bruto:'Valor bruto',liquido:'Valor líquido',valor:'Valor histórico',forma:'Forma de pagamento informada',origem:'Origem'};return <label key={k}>{captions[k]||k.replaceAll('_',' ')}{typeof edit.expected[k]==='object'&&edit.expected[k]!==null?<textarea value={typeof v==='string'?v:JSON.stringify(v)} onChange={e=>setValues(old=>({...old,[k]:e.target.value}))}/>:typeof edit.expected[k]==='boolean'?<input type="checkbox" checked={v===true||v==='true'} onChange={e=>setValues(old=>({...old,[k]:e.target.checked}))}/>:<input type={['bruto','liquido','valor'].includes(k)||typeof edit.expected[k]==='number'?'number':k==='data'?'date':'text'} step={['bruto','liquido','valor'].includes(k)?'.01':undefined} required={k==='cliente'} value={v??''} onChange={e=>setValues(old=>({...old,[k]:e.target.value}))}/>}</label>})}</div><label>Motivo da alteração<textarea required minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><div className="inf-row-end"><button type="submit" className="inf-btn primary" disabled={saving||reason.trim().length<5}>Salvar alteração</button><button type="button" className="inf-btn" disabled={saving} onClick={()=>setEdit(null)}>Cancelar</button></div></form>}
  {errors.length>0&&<p role="alert" className="ii-profile-warning">Consulta complementar incompleta: {errors.join(' · ')}</p>}
  {tab==='resumo'&&<section className="ii-profile-records"><IdentityReview client={client} db={db} company={company} admin={admin} onChanged={onChanged} onOpenRelated={onOpenRelated}/><article className="ii-profile-record ii-conflict-summary"><h3>Nível de conflituosidade no atendimento</h3><strong>{currentConflictLevel?currentConflictLevel.emoji+' '+currentConflict.score+'% · '+currentConflictLevel.label:'Não avaliado'}</strong><small>{currentConflict?.created_at?'Última avaliação: '+date(currentConflict.created_at):'Sem avaliação registrada'}</small><button type="button" className="inf-btn" onClick={()=>setTab('conflito')}>Avaliar e ver histórico</button></article><WorkflowRecords records={workflowCards} loading={workflowBusy} error={workflowError} short onFull={()=>setTab('fluxos')}/><article className="ii-profile-record ii-quitacao-summary"><h3>Quitação e acompanhamento</h3><strong>{fmt(quitacaoStats.total)} registro(s) · {fmt(quitacaoStats.reportedPaid)} quitado(s) informado(s)</strong><small>{fmt(quitacaoStats.inProgress)} em andamento · {fmt(quitacaoStats.critical)} críticos · {fmt(quitacaoStats.seized)} apreendidos</small><button type="button" className="inf-btn" onClick={()=>setTab('quitacao')}>Ver detalhes da quitação</button></article><SaleOverview sales={client.vendas} totals={saleSummary} onEdit={admin?s=>startEdit('venda',s):undefined}/><FinancialHistory events={financialEvents} statuses={paymentStatuses} paymentLabel={paymentLabel}/><ComplementaryRecords records={supplements} types={['seguro','administrativo','laudo','cobranca']}/><article className="ii-profile-record"><h3>Identificação e contato</h3>{admin&&client.historical_id&&<button type="button" className="inf-btn" onClick={()=>startEdit('cadastro',client)}><Edit3 size={14}/> Editar cadastro</button>}<Fields compact items={ [['Nome',client.cliente],['Bancos associados',bankNames.join(' · ')||null],['CPF',contact.docs.join(' · ')||null],['Telefone',contact.phones.join(' · ')||null],['E-mail',contact.emails.join(' · ')||null],['Última venda',date(client.ultima_venda)]] }/>{(!contact.docs.length||!contact.emails.length||!contact.phones.length)&&<small className="ii-source-note">Completar cadastro: {[!contact.docs.length?'CPF':null,!contact.emails.length?'e-mail':null,!contact.phones.length?'telefone':null].filter(Boolean).join(', ')}. {client.processos[0]&&<Link href={'/processos?processo='+encodeURIComponent(String(client.processos[0].id))+'&acao=editar-cliente'}>Editar contatos</Link>}</small>}</article><article className="ii-profile-record"><h3>Produtos identificados</h3>{products.length?<div className="ii-profile-product-list">{products.map(p=><span key={p.name}>{p.name}</span>)}</div>:<Empty>Não há produto identificado nas fontes carregadas.</Empty>}</article><article className="ii-profile-record"><h3>Resumo processual</h3>{client.processos.length?client.processos.map(p=><p key={p.id}><Link href={'/processos?buscar='+encodeURIComponent(p.protocolo_ref||p.cliente||'')}>{p.protocolo_ref||'Processo sem CNJ'}</Link> · {displayCell(p.status_interno)} · Retorno: {date(p.proximo_retorno)}</p>):<Empty>Nenhum processo associado a esta ficha.</Empty>}</article><ActivityHistory details={details} loading={busy} short onFull={()=>setTab('historico')}/></section>}
  {tab==='conflito'&&<section className="ii-profile-records"><InfinitumConflictRating db={db} company={company} client={client} clientRef={client.processos?.[0]?.id!=null?'p:'+String(client.processos[0].id):String(client.id)} history={conflictHistory} onSaved={refreshStatementDetails}/></section>}
   {tab==='processos'&&<section className="ii-profile-records">{client.processos.length?client.processos.map(p=><article className="ii-profile-record" key={p.id}><h3>{p.protocolo_ref||'Processo sem CNJ'}</h3><p>{linkLabel(p.vinculo)}</p><Fields items={ [['Cliente no processo',p.cliente],['Tribunal',p.tribunal],['Advogado',p.advogado],['Situação interna',p.status_interno],['Andamento cadastrado',p.status],['Produto cadastrado',p.produtos],['Último retorno',date(p.ultimo_retorno)],['Próximo retorno',date(p.proximo_retorno)],['Prazo judicial cadastrado',date(p.proximo_prazo)]] }/><Link className="inf-btn" href={'/processos?buscar='+encodeURIComponent(p.protocolo_ref||p.cliente||'')}><Gavel size={15}/> Abrir na carteira</Link><HermesPortfolioReading db={db} companyId={company} processId={p.id}/><div className="ii-inline-actions"><button type="button" className="inf-btn" disabled={exporting||saving||workflowBusy} onClick={()=>exportStatement(p)}><Download size={14}/> Extrato do processo em PDF</button><Link className="inf-btn" href={'/processos?processo='+encodeURIComponent(String(p.id))+'&acao=editar-cliente'}><Edit3 size={14}/> Editar contatos</Link><Link className="inf-btn" href={'/processos?processo='+encodeURIComponent(String(p.id))+'&acao=editar-processo'}><Edit3 size={14}/> Editar processo e produtos</Link><Link className="inf-btn" href={'/processos?processo='+encodeURIComponent(String(p.id))+'&acao=editar-cnj'}><Edit3 size={14}/> Editar CNJ</Link></div></article>):<Empty>Nenhum processo associado a esta ficha.</Empty>}</section>}
  {tab==='vendas'&&<section><h3>Histórico de vendas ({fmt(client.vendas_count)})</h3><p className="inf-note">Valores e formas de pagamento da venda de origem.</p>{client.vendas.length?<SaleRows sales={client.vendas} onEdit={admin?s=>startEdit('venda',s):undefined}/>:<Empty>Nenhuma venda histórica associada.</Empty>}</section>}
  {tab==='quitacao'&&<section className="ii-profile-records"><QuitacaoRecords records={quitacaoRecords}/></section>}
   {tab==='fluxos'&&<section className="ii-profile-records"><WorkflowRecords records={workflowCards} loading={workflowBusy} error={workflowError}/></section>}
   {tab==='produtos'&&<section className="ii-profile-records">{products.length?products.map(p=>{const totals=saleSummary.products.find(s=>normalizeClientName(s.label)===normalizeClientName(p.name));return <article className="ii-profile-record" key={p.name}><h3>{p.name}</h3><p>Fontes: {[...p.origins].join(' · ')}</p>{totals?<><p>{fmt(totals.count)} venda(s) registrada(s)</p><SaleAmounts totals={totals}/></>:<p className="inf-note">Nenhum valor de venda associado a este produto.</p>}<small>Edite o produto na venda ou no cadastro processual correspondente.</small></article>}):<Empty>{busy?'Carregando fontes históricas…':'Nenhum produto identificado nas fontes disponíveis.'}</Empty>}</section>}
  {tab==='comercial'&&<section className="ii-profile-records">{client.negocios.length?client.negocios.map(n=><article className="ii-profile-record" key={n.id}><h3>{n.servico_nome||'Negócio comercial'}</h3><p>{linkLabel(n.vinculo)}</p><Fields items={ [['Situação',n.status],['Valor total',money(n.valor_total)],['Entrada',money(n.valor_entrada)],['Responsável',n.responsavel],['Origem',n.origem],['Fechamento',date(n.data_fechamento)],['Próximo retorno',date(n.next_follow_up)],['Observação',n.observacao]] }/>{admin&&<button type="button" className="inf-btn" onClick={()=>onManage?.('negocios',n)}><Edit3 size={14}/> Editar negócio</button>}</article>):<Empty>{warnings.length?'Nenhum negócio retornado nas fontes disponíveis.':'Nenhum negócio operacional associado.'}</Empty>}</section>}
  {tab==='financeiro'&&<section className="ii-profile-records"><FinancialHistory events={financialEvents} statuses={paymentStatuses} paymentLabel={paymentLabel}/><ComplementaryRecords records={supplements} types={['seguro','cobranca']} title="Seguros, reembolsos e cobranças"/><p className="inf-note">Contas do financeiro operacional</p>{client.receber.length?client.receber.map(r=><article className="ii-profile-record" key={r.id}><h3>{r.descricao||'Conta a receber'}</h3><p>{linkLabel(r.vinculo)}</p><Fields items={ [['Valor',money(r.valor)],['Vencimento',date(r.vencimento)],['Situação registrada',r.status],['Pagamento registrado',date(r.pago_em)],['Forma',r.forma_pagamento],['Observação',r.observacao]] }/>{admin&&<button type="button" className="inf-btn" onClick={()=>onManage?.('receber',r)}><Edit3 size={14}/> Editar conta</button>}</article>):<Empty>{warnings.length?'Nenhuma conta retornada nas fontes disponíveis.':'Nenhuma conta operacional associada.'}</Empty>}</section>}
  {tab==='historico'&&<section className="ii-profile-records">{client.processos.map(p=><article className="ii-profile-record" key={p.id}><h3>{p.protocolo_ref||'Processo sem CNJ'}</h3><HermesPortfolioReading db={db} companyId={company} processId={p.id}/></article>)}<ActivityHistory details={details} loading={busy}/><ComplementaryRecords records={supplements}/><h3>Registros de origem ({fmt(history.length)})</h3>{history.map((h,i)=><details className="ii-profile-record" key={h.aba_origem+':'+h.ordem_origem+':'+i}><summary>{h.aba_origem} · {date(h.registro_origem?.data)}</summary>{admin&&<button type="button" className="inf-btn" onClick={()=>startEdit('historico',h)}><Edit3 size={14}/> Editar registro</button>}<Fields items={Object.entries(h.registro_origem||{}).filter(([k])=>!['linha','id_origem'].includes(k)).map(([k,v])=>[k.replaceAll('_',' '),typeof v==='object'&&v!==null?JSON.stringify(v):v])}/></details>)}{!busy&&!history.length&&<Empty>Nenhum histórico de origem associado.</Empty>}</section>}
 </div></PortfolioDialog>;
}
