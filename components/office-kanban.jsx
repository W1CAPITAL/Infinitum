'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Plus,RefreshCw,GripVertical,ArrowRight,Scale,CheckCircle2,Settings2,Pencil,Trash2,FileDown,ChevronUp,ChevronDown,Workflow,CalendarDays,UserRound,X} from 'lucide-react';
import SecuredWorkspace from './secured-workspace';
import {withAuthDeadline} from '../lib/auth-deadline.mjs';
import {buildWorkflowColumns,createWorkflowStageKey,DEFAULT_WORKFLOW_STAGES} from '../lib/office-workflows.mjs';
import {buildOfficeWorkflowPdf} from '../lib/office-workflow-pdf.mjs';

const CARD_TYPES=['tarefa','processo','peca','lead','outro'];
const PRIORITIES=['normal','alta','urgente'];
const todayInSaoPaulo=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const blankCard=stageId=>({title:'',description:'',stage_id:stageId||'',priority:'normal',card_type:'tarefa',due_on:'',assigned_to:'',cliente_operacao_id:'',cliente_nome_snapshot:''});
async function fetchWorkflowCards(db,empresaId,flowId){
 const all=[],size=500,max=30000;
 for(let offset=0;offset<max;offset+=size){
  const result=await withAuthDeadline(db.from('office_workflow_cards')
   .select('id,title,description,stage,stage_id,flow_id,priority,card_type,due_on,assigned_to,cliente_operacao_id,cliente_nome_snapshot,created_at,updated_at')
   .eq('empresa_id',empresaId).eq('flow_id',flowId)
   .order('updated_at',{ascending:false}).order('id',{ascending:true})
   .range(offset,offset+size-1),12000);
  if(result.error)throw Error('Cartões indisponíveis: '+result.error.message);
  const batch=result.data||[];all.push(...batch);
  if(batch.length<size)return all;
 }
 throw Error('O fluxo ultrapassou o limite de segurança de 30.000 cartões; a lista não foi apresentada como completa.');
}

function Board({db,session}){
 const [empresaId,setEmpresaId]=useState('');
 const [flows,setFlows]=useState([]),[activeFlowId,setActiveFlowId]=useState('');
 const [stages,setStages]=useState([]),[cards,setCards]=useState([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[exporting,setExporting]=useState(false);
 const [notice,setNotice]=useState(''),[dragged,setDragged]=useState('');
 const [filter,setFilter]=useState(''),[priorityFilter,setPriorityFilter]=useState(''),[typeFilter,setTypeFilter]=useState(''),[stageFilter,setStageFilter]=useState(''),[dueFilter,setDueFilter]=useState(''),[responsibleFilter,setResponsibleFilter]=useState('');
 const [adding,setAdding]=useState(false),[editingCard,setEditingCard]=useState('');
 const [form,setForm]=useState(blankCard(''));
 const [clientQuery,setClientQuery]=useState(''),[clientOptions,setClientOptions]=useState([]),[clientLoading,setClientLoading]=useState(false);
 const [flowPanel,setFlowPanel]=useState(false),[editingFlow,setEditingFlow]=useState(false),[flowForm,setFlowForm]=useState({name:'',description:''});
 const [stagePanel,setStagePanel]=useState(false),[stageDrafts,setStageDrafts]=useState({}),[newStage,setNewStage]=useState({name:'',hint:''});
 const [mobileStage,setMobileStage]=useState('');
 const today=useMemo(()=>todayInSaoPaulo(),[]);
 const activeFlow=useMemo(()=>flows.find(f=>String(f.id)===String(activeFlowId))||null,[flows,activeFlowId]);

 const load=useCallback(async(targetFlowId='')=>{
  setLoading(true);setNotice('');
  try{
   const companyResult=await db.rpc('get_user_empresa_id');
   if(companyResult.error)throw Error('Não foi possível identificar a empresa: '+companyResult.error.message);
   let tenant=companyResult.data;
   if(!tenant&&session?.user?.id){
    const userResult=await db.from('usuarios').select('empresa_id').eq('auth_user_id',session.user.id).maybeSingle();
    if(!userResult.error)tenant=userResult.data?.empresa_id||'';
   }
   if(!tenant)throw Error('Empresa não identificada para este usuário.');
   setEmpresaId(tenant);
   const flowResult=await withAuthDeadline(db.from('office_workflow_flows').select('*').eq('empresa_id',tenant).eq('is_archived',false).order('sort_order',{ascending:true}).order('created_at',{ascending:true}),12000);
   if(flowResult.error)throw Error('Fluxos indisponíveis: '+flowResult.error.message);
   let available=flowResult.data||[];
   if(!available.length){
    const created=await db.from('office_workflow_flows').insert({empresa_id:tenant,owner_id:session.user.id,name:'Fluxos e procedimentos',description:'Fluxo principal do escritório.',sort_order:0,is_default:true}).select('*').single();
    if(created.error||!created.data)throw Error('Não foi possível criar o fluxo inicial: '+(created.error?.message||'registro não confirmado'));
    const initialStages=DEFAULT_WORKFLOW_STAGES.map(s=>({...s,empresa_id:tenant,flow_id:created.data.id}));
    const stageInsert=await db.from('office_workflow_stages').insert(initialStages);
    if(stageInsert.error){
     await db.from('office_workflow_flows').delete().eq('id',created.data.id);
     throw Error('Fluxo criado, mas as etapas iniciais não foram salvas: '+stageInsert.error.message);
    }
    available=[created.data];
   }
   setFlows(available);
   const selected=available.find(f=>String(f.id)===String(targetFlowId))||available.find(f=>f.is_default)||available[0];
   setActiveFlowId(selected.id);
   const [stageResult,rows]=await Promise.all([
    withAuthDeadline(db.from('office_workflow_stages').select('*').eq('empresa_id',tenant).eq('flow_id',selected.id).order('sort_order',{ascending:true}).order('created_at',{ascending:true}),12000),
    fetchWorkflowCards(db,tenant,selected.id)
   ]);
   if(stageResult.error)throw Error('Etapas indisponíveis: '+stageResult.error.message);
   const clientIds=[...new Set(rows.map(x=>x.cliente_operacao_id).filter(Boolean))];
   let names=new Map();
   if(clientIds.length){
    const clientResult=await db.from('clientes_operacao').select('id,cliente').in('id',clientIds);
    if(!clientResult.error)names=new Map((clientResult.data||[]).map(x=>[String(x.id),x.cliente]));
   }
   setStages(stageResult.data||[]);
   setCards(rows.map(x=>({...x,cliente_nome_snapshot:x.cliente_nome_snapshot||names.get(String(x.cliente_operacao_id))||''})));
   setStageFilter('');
   setMobileStage((stageResult.data||[])[0]?.stage_key||'');
  }catch(e){setNotice(String(e?.message||e))}
  finally{setLoading(false)}
 },[db,session?.user?.id]);

 useEffect(()=>{load()},[load]);
 useEffect(()=>{
  const term=clientQuery.trim();
  if(term.length<2){setClientOptions(old=>old.filter(x=>String(x.id)===String(form.cliente_operacao_id)));return}
  let live=true;setClientLoading(true);
  db.from('clientes_operacao').select('id,cliente').ilike('cliente','%'+term+'%').order('cliente',{ascending:true}).limit(20)
   .then(({data,error})=>{if(!live)return;if(error)setNotice('Busca de clientes indisponível: '+error.message);else{const options=data||[];if(form.cliente_operacao_id&&!options.some(x=>String(x.id)===String(form.cliente_operacao_id)))options.unshift({id:form.cliente_operacao_id,cliente:form.cliente_nome_snapshot||'Cliente vinculado'});setClientOptions(options)}})
   .catch(e=>{if(live)setNotice('Busca de clientes indisponível: '+String(e?.message||e))})
   .finally(()=>{if(live)setClientLoading(false)});
  return()=>{live=false};
 },[db,clientQuery,form.cliente_operacao_id,form.cliente_nome_snapshot]);

 const visible=useMemo(()=>cards.filter(x=>{
  if(priorityFilter&&x.priority!==priorityFilter)return false;
  if(typeFilter&&x.card_type!==typeFilter)return false;
  if(responsibleFilter&&!String(x.assigned_to||'').toLowerCase().includes(responsibleFilter.toLowerCase()))return false;
  if(stageFilter&&String(x.stage_id)!==String(stageFilter))return false;
  if(dueFilter){
   const d=String(x.due_on||'');
   if(dueFilter==='undated'&&d)return false;
   if(dueFilter==='overdue'&&(!d||d>=today))return false;
   if(dueFilter==='today'&&d!==today)return false;
   if(dueFilter==='next7'){
    const end=new Date(Date.parse(today+'T12:00:00Z')+7*86400000).toISOString().slice(0,10);
    if(!d||d<today||d>end)return false;
   }
  }
  return [x.title,x.description,x.assigned_to,x.cliente_nome_snapshot].some(z=>String(z||'').toLowerCase().includes(filter.toLowerCase()));
 }),[cards,filter,priorityFilter,typeFilter,responsibleFilter,stageFilter,dueFilter,today]);
 const columns=useMemo(()=>buildWorkflowColumns(stages,visible),[stages,visible]);
 const mobileStageSelected=columns.some(x=>x.key===mobileStage)?mobileStage:columns[0]?.key||'';

 function openNewCard(stageId=''){
  setEditingCard('');setForm(blankCard(stageId||stages[0]?.id||''));setClientQuery('');setClientOptions([]);setAdding(true);
 }
 async function openEditCard(card){
  let clientName=card.cliente_nome_snapshot||'';
  let options=[];
  if(card.cliente_operacao_id){
   const lookup=await db.from('clientes_operacao').select('id,cliente').eq('id',card.cliente_operacao_id).maybeSingle();
   if(!lookup.error&&lookup.data){clientName=lookup.data.cliente;options=[lookup.data]}
   else options=[{id:card.cliente_operacao_id,cliente:clientName||'Cliente vinculado'}];
  }
  setEditingCard(card.id);
  setForm({title:card.title||'',description:card.description||'',stage_id:card.stage_id||'',priority:card.priority||'normal',card_type:card.card_type||'tarefa',due_on:card.due_on||'',assigned_to:card.assigned_to||'',cliente_operacao_id:card.cliente_operacao_id||'',cliente_nome_snapshot:clientName});
  setClientQuery(clientName);
  setClientOptions(options);
  setAdding(true);
 }
 async function saveCard(e){
  e.preventDefault();if(busy||!activeFlow||!form.stage_id)return;
  const stage=stages.find(x=>String(x.id)===String(form.stage_id));
  if(!stage){setNotice('Selecione uma etapa válida deste fluxo.');return}
  setBusy(true);setNotice('');
  const row={
   empresa_id:empresaId,flow_id:activeFlow.id,stage_id:stage.id,stage:stage.stage_key,
   title:form.title.trim(),description:form.description.trim(),priority:form.priority,card_type:form.card_type,
   due_on:form.due_on||null,assigned_to:form.assigned_to.trim()||null,
   cliente_operacao_id:form.cliente_operacao_id||null,
   cliente_nome_snapshot:form.cliente_operacao_id?String(form.cliente_nome_snapshot||'').trim()||null:null,
   updated_at:new Date().toISOString()
  };
  const result=editingCard
   ?await db.from('office_workflow_cards').update(row).eq('id',editingCard).eq('flow_id',activeFlow.id).select('id').maybeSingle()
   :await db.from('office_workflow_cards').insert({...row,owner_id:session.user.id,source:'manual'}).select('id').maybeSingle();
  if(result.error||!result.data)setNotice('Card não salvo: '+(result.error?.message||'registro não confirmado'));
  else{setNotice(editingCard?'Card atualizado e vinculado à ficha do cliente.':'Card salvo no fluxo e vinculado à ficha do cliente.');setAdding(false);setEditingCard('');await load(activeFlow.id)}
  setBusy(false);
 }
 async function move(id,stageId){
  if(busy)return;
  const stage=stages.find(x=>String(x.id)===String(stageId));
  const card=cards.find(x=>String(x.id)===String(id));
  if(!stage||!card||String(card.stage_id)===String(stage.id))return;
  setBusy(true);setNotice('');
  const {data,error}=await db.from('office_workflow_cards').update({stage:stage.stage_key,stage_id:stage.id,updated_at:new Date().toISOString()}).eq('id',id).eq('flow_id',activeFlow?.id).select('id,stage_id').maybeSingle();
  if(error||!data)setNotice('Movimentação recusada: '+(error?.message||'sem autorização ou registro inexistente'));
  else{setCards(old=>old.map(x=>x.id===id?{...x,stage_id:stage.id,stage:stage.stage_key}:x));setNotice('Etapa atualizada: '+stage.name)}
  setDragged('');setBusy(false);
 }
 async function createFlow(e){
  e.preventDefault();if(busy||!empresaId)return;
  const name=flowForm.name.trim();if(name.length<2){setNotice('Informe um nome para o fluxo.');return}
  setBusy(true);setNotice('');
  const result=await db.from('office_workflow_flows').insert({empresa_id:empresaId,owner_id:session.user.id,name,description:flowForm.description.trim(),sort_order:flows.length,is_default:flows.length===0}).select('*').single();
  if(result.error||!result.data){setNotice('Fluxo não criado: '+(result.error?.message||'registro não confirmado'));setBusy(false);return}
  const initial=DEFAULT_WORKFLOW_STAGES.map(s=>({...s,empresa_id:empresaId,flow_id:result.data.id}));
  const stageResult=await db.from('office_workflow_stages').insert(initial);
  if(stageResult.error){
   await db.from('office_workflow_flows').delete().eq('id',result.data.id);
   setNotice('Não foi possível criar as etapas do novo fluxo: '+stageResult.error.message);
  }else{
   setFlowForm({name:'',description:''});setFlowPanel(false);setNotice('Novo tipo de fluxo criado com cinco etapas editáveis.');await load(result.data.id);
  }
  setBusy(false);
 }
 async function saveFlow(e){
  e.preventDefault();if(!activeFlow||busy)return;
  if(flowForm.name.trim().length<2){setNotice('Informe um nome para o fluxo.');return}
  setBusy(true);
  const {error}=await db.from('office_workflow_flows').update({name:flowForm.name.trim(),description:flowForm.description.trim(),updated_at:new Date().toISOString()}).eq('id',activeFlow.id);
  if(error)setNotice('Fluxo não atualizado: '+error.message);
  else{setNotice('Nome e descrição do fluxo atualizados.');setFlowPanel(false);setEditingFlow(false);await load(activeFlow.id)}
  setBusy(false);
 }
 function openFlowEditor(){setFlowForm({name:activeFlow?.name||'',description:activeFlow?.description||''});setEditingFlow(true);setFlowPanel(true)}
 function openStageEditor(){
  setStageDrafts(Object.fromEntries(stages.map(s=>[s.id,{name:s.name,hint:s.hint||'',color:s.color||'#788493'}])));
  setStagePanel(x=>!x);
 }
 async function saveStage(stage){
  const draft=stageDrafts[stage.id];if(!draft||draft.name.trim().length<2)return;
  setBusy(true);setNotice('');
  const {error}=await db.from('office_workflow_stages').update({name:draft.name.trim(),hint:draft.hint.trim(),color:draft.color,updated_at:new Date().toISOString()}).eq('id',stage.id);
  if(error)setNotice('Etapa não atualizada: '+error.message);
  else{setNotice('Etapa atualizada. Os cartões mantiveram o vínculo.');await load(activeFlow.id)}
  setBusy(false);
 }
 async function addStage(e){
  e.preventDefault();if(busy||!activeFlow||newStage.name.trim().length<2)return;
  setBusy(true);setNotice('');
  const stage_key=createWorkflowStageKey(newStage.name,stages.map(s=>s.stage_key));
  const {error}=await db.from('office_workflow_stages').insert({empresa_id:empresaId,flow_id:activeFlow.id,stage_key,name:newStage.name.trim(),hint:newStage.hint.trim(),sort_order:Math.max(0,...stages.map(s=>Number(s.sort_order||0)))+10,color:'#788493',is_terminal:false});
  if(error)setNotice('Nova etapa não criada: '+error.message);
  else{setNewStage({name:'',hint:''});setNotice('Nova etapa adicionada ao fluxo.');await load(activeFlow.id)}
  setBusy(false);
 }
 async function reorderStage(stage,direction){
  const ordered=[...stages].sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0));
  const index=ordered.findIndex(x=>x.id===stage.id),next=index+direction;
  if(index<0||next<0||next>=ordered.length||busy)return;
  [ordered[index],ordered[next]]=[ordered[next],ordered[index]];
  setBusy(true);
  const results=await Promise.all(ordered.map((item,i)=>db.from('office_workflow_stages').update({sort_order:(i+1)*10,updated_at:new Date().toISOString()}).eq('id',item.id)));
  const failure=results.find(x=>x.error);
  if(failure)setNotice('Não foi possível reordenar as etapas: '+failure.error.message);
  else{setNotice('Ordem das etapas atualizada.');await load(activeFlow.id)}
  setBusy(false);
 }
 async function deleteStage(stage){
  const count=cards.filter(x=>String(x.stage_id)===String(stage.id)).length;
  if(count){setNotice('Mova os cartões desta etapa antes de removê-la.');return}
  if(stages.length<=1){setNotice('O fluxo precisa manter pelo menos uma etapa.');return}
  if(!window.confirm('Remover a etapa '+stage.name+'?'))return;
  setBusy(true);
  const {error}=await db.from('office_workflow_stages').delete().eq('id',stage.id);
  if(error)setNotice('Etapa não removida: '+error.message);
  else{setNotice('Etapa removida.');await load(activeFlow.id)}
  setBusy(false);
 }
 async function exportPdf(){
  if(!activeFlow||exporting)return;
  setExporting(true);setNotice('');
  try{
   const bytes=buildOfficeWorkflowPdf(activeFlow,stages,cards);
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
   const a=document.createElement('a');
   a.href=url;a.download='infinitum-fluxo-'+activeFlow.name.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.pdf';
   document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   setNotice('PDF do fluxo exportado com todas as etapas e cartões.');
  }catch(e){setNotice('Não foi possível exportar o PDF: '+String(e?.message||e))}
  finally{setExporting(false)}
 }
 return <main className="inf-studio office-workflow-screen">
  <header className="inf-heading"><div><small>PROCEDIMENTOS · CONTROLADORIA JURÍDICA</small><h1>Fluxos e procedimentos</h1>
    <p>Crie tipos de fluxo, personalize etapas e acompanhe os cartões vinculados à Ficha 360°.</p></div>
   <div className="inf-actions"><button className="inf-btn" type="button" onClick={()=>load(activeFlowId)} disabled={busy||loading}><RefreshCw size={15}/> Atualizar</button><button className="inf-btn" type="button" onClick={exportPdf} disabled={busy||loading||exporting||!activeFlow}><FileDown size={15}/> {exporting?'Gerando PDF…':'Exportar PDF'}</button><button className="inf-btn primary" type="button" onClick={()=>openNewCard()} disabled={!activeFlow}><Plus size={15}/> Novo card</button></div>
  </header>
  {notice&&<p className="inf-note" role="status">{notice}</p>}
  <section className="office-flow-selector inf-panel" aria-label="Tipos de fluxo">
   <div className="office-flow-selector-heading"><div><small>TIPOS DE FLUXO</small><strong>{flows.length} fluxo(s) configurado(s)</strong></div><button className="inf-btn primary" type="button" onClick={()=>{setEditingFlow(false);setFlowForm({name:'',description:''});setFlowPanel(x=>!x)}}><Workflow size={15}/> Novo tipo de fluxo</button></div>
   <div className="office-flow-selector-row"><label>Fluxo ativo<select aria-label="Selecionar tipo de fluxo" value={activeFlowId} onChange={e=>load(e.target.value)} disabled={loading||busy}>{flows.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>{activeFlow&&<button type="button" className="inf-btn" onClick={openFlowEditor}><Pencil size={14}/> Renomear fluxo</button>}<button type="button" className="inf-btn" onClick={openStageEditor} disabled={!activeFlow}><Settings2 size={14}/> Editar etapas</button></div>
   {flowPanel&&<form className="office-form-col office-flow-form" onSubmit={editingFlow?saveFlow:createFlow}><h2>{editingFlow?'Editar tipo de fluxo':'Criar novo tipo de fluxo'}</h2><div className="inf-fields"><label>Nome do fluxo<input required minLength={2} maxLength={100} value={flowForm.name} onChange={e=>setFlowForm({...flowForm,name:e.target.value})} placeholder="Ex.: Atendimento, Contratos, Audiências"/></label><label style={{gridColumn:'1/-1'}}>Descrição<textarea maxLength={1200} value={flowForm.description} onChange={e=>setFlowForm({...flowForm,description:e.target.value})} placeholder="Explique a finalidade deste fluxo."/></label></div><div className="inf-row-end"><button type="submit" className="inf-btn primary" disabled={busy}>{editingFlow?'Salvar alterações':'Criar fluxo'}</button><button type="button" className="inf-btn" onClick={()=>setFlowPanel(false)} disabled={busy}>Cancelar</button></div></form>}
   {stagePanel&&<section className="office-stage-settings"><div className="office-stage-settings-heading"><h2>Etapas de {activeFlow?.name}</h2><button className="inf-btn" type="button" onClick={()=>setStagePanel(false)}><X size={14}/> Fechar</button></div>
    {stages.map((stage,index)=><div className="office-stage-settings-row" key={stage.id}><div className="office-stage-settings-order"><button type="button" aria-label={'Subir etapa '+stage.name} disabled={busy||index===0} onClick={()=>reorderStage(stage,-1)}><ChevronUp size={14}/></button><button type="button" aria-label={'Descer etapa '+stage.name} disabled={busy||index===stages.length-1} onClick={()=>reorderStage(stage,1)}><ChevronDown size={14}/></button></div><label>Nome<input value={stageDrafts[stage.id]?.name??stage.name} onChange={e=>setStageDrafts(old=>({...old,[stage.id]:{...(old[stage.id]||stage),name:e.target.value}}))}/></label><label>Descrição curta<input value={stageDrafts[stage.id]?.hint??stage.hint??''} onChange={e=>setStageDrafts(old=>({...old,[stage.id]:{...(old[stage.id]||stage),hint:e.target.value}}))}/></label><label>Cor<input type="color" value={stageDrafts[stage.id]?.color??stage.color??'#788493'} onChange={e=>setStageDrafts(old=>({...old,[stage.id]:{...(old[stage.id]||stage),color:e.target.value}}))}/></label><button className="inf-btn" type="button" disabled={busy} onClick={()=>saveStage(stage)}>Salvar</button><button className="inf-btn danger" type="button" disabled={busy||cards.some(c=>String(c.stage_id)===String(stage.id))||stages.length<=1} onClick={()=>deleteStage(stage)} title="Só é possível remover uma etapa vazia"><Trash2 size={14}/></button></div>)}
    <form className="office-add-stage-form" onSubmit={addStage}><h3>Adicionar nova etapa</h3><label>Nome da etapa<input required minLength={2} maxLength={80} value={newStage.name} onChange={e=>setNewStage({...newStage,name:e.target.value})} placeholder="Ex.: Aguardando documentos"/></label><label>Descrição curta<input maxLength={180} value={newStage.hint} onChange={e=>setNewStage({...newStage,hint:e.target.value})} placeholder="O que acontece nesta fase?"/></label><button className="inf-btn primary" type="submit" disabled={busy}><Plus size={14}/> Adicionar etapa</button></form>
   </section>}
  </section>
  <div className="blackhole-kanban-toolbar" aria-label="Filtros do fluxo jurídico">
   <label>Etapa<select aria-label="Filtrar por etapa" value={stageFilter} onChange={e=>setStageFilter(e.target.value)}><option value="">Todas</option>{stages.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
   <label>Prioridade<select aria-label="Filtrar por prioridade" value={priorityFilter} onChange={e=>setPriorityFilter(e.target.value)}><option value="">Todas</option>{PRIORITIES.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
   <label>Tipo de cartão<select aria-label="Filtrar por tipo" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="">Todos</option>{CARD_TYPES.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
   <label>Prazo<select aria-label="Filtrar por prazo" value={dueFilter} onChange={e=>setDueFilter(e.target.value)}><option value="">Todos</option><option value="overdue">Vencidos</option><option value="today">Hoje</option><option value="next7">Próximos 7 dias</option><option value="undated">Sem data</option></select></label>
   <label>Responsável<input type="search" aria-label="Filtrar por responsável" value={responsibleFilter} onChange={e=>setResponsibleFilter(e.target.value)} placeholder="Nome do responsável"/></label>
   {(priorityFilter||typeFilter||stageFilter||dueFilter||responsibleFilter||filter)&&<button className="inf-btn" type="button" onClick={()=>{setPriorityFilter('');setTypeFilter('');setStageFilter('');setDueFilter('');setResponsibleFilter('');setFilter('')}}>Limpar filtros</button>}
  </div>
  <div className="office-workflow-tools"><input className="inf-search" aria-label="Filtrar cartões" value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Buscar cartão, cliente, etapa ou responsável"/><span className="office-hint">{visible.length} exibidos de {cards.length} cartões · Arraste ou use Avançar</span></div>
  {adding&&<section id="office-new-card" className="inf-panel"><h2>{editingCard?'Editar cartão':'Novo cartão'} · {activeFlow?.name}</h2><form className="office-form-col" onSubmit={saveCard}>
   <div className="inf-fields"><label>Título<input required minLength={3} maxLength={220} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
    <label>Etapa<select value={form.stage_id} onChange={e=>setForm({...form,stage_id:e.target.value})} required>{stages.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label>Tipo<select value={form.card_type} onChange={e=>setForm({...form,card_type:e.target.value})}>{CARD_TYPES.map(t=><option key={t} value={t}>{t}</option>)}</select></label>
    <label>Prioridade<select value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}>{PRIORITIES.map(t=><option key={t} value={t}>{t}</option>)}</select></label>
    <label>Data limite<input type="date" value={form.due_on} onChange={e=>setForm({...form,due_on:e.target.value})}/></label>
    <label>Responsável<input maxLength={140} value={form.assigned_to} onChange={e=>setForm({...form,assigned_to:e.target.value})}/></label>
    <label style={{gridColumn:'1/-1'}}>Vincular à Ficha 360°<input value={clientQuery} onChange={e=>setClientQuery(e.target.value)} placeholder="Digite pelo menos 2 letras do nome do cliente"/></label>
    <label style={{gridColumn:'1/-1'}}>Cliente selecionado<select value={form.cliente_operacao_id} onChange={e=>{const item=clientOptions.find(x=>String(x.id)===String(e.target.value));setForm(old=>({...old,cliente_operacao_id:e.target.value,cliente_nome_snapshot:item?.cliente||''}));if(item)setClientQuery(item.cliente)}}><option value="">Não vincular cliente</option>{clientOptions.map(c=><option key={c.id} value={c.id}>{c.cliente}</option>)}</select><small>{clientLoading?'Buscando clientes…':form.cliente_operacao_id?'Este cartão aparecerá na Ficha 360° vinculada.':'Sem vínculo, o cartão permanece apenas no fluxo.'}</small></label>
    <label style={{gridColumn:'1/-1'}}>Detalhes<textarea maxLength={2000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label></div>
    <div className="inf-row-end"><button type="submit" className="inf-btn primary" disabled={busy||!stages.length}>{busy?'Salvando…':'Salvar no fluxo'}</button><button type="button" className="inf-btn" disabled={busy} onClick={()=>{setAdding(false);setEditingCard('')}}>Cancelar</button></div>
   </form></section>}
  <nav className="office-mobile-stage-tabs" role="tablist" aria-label="Etapas do fluxo no celular">{stages.map(stage=><button key={stage.id} type="button" role="tab" aria-controls={'office-stage-'+stage.id} aria-selected={mobileStageSelected===stage.key} onClick={()=>{setStageFilter('');setMobileStage(stage.key)}}>{stage.name}<span>{visible.filter(x=>String(x.stage_id)===String(stage.id)).length}</span></button>)}</nav>
  {loading?<p className="inf-note">Carregando tipos de fluxo, etapas e cartões…</p>:<div className="office-kanban-columns" role="list" aria-label="Kanban jurídico">
   {columns.map((stage,idx)=><section key={stage.id} id={'office-stage-'+stage.id} data-stage={stage.stage_key} data-mobile-current={stage.key===mobileStageSelected} className="office-kanban-column" aria-label={stage.name} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('text/plain')||dragged;move(id,stage.id)}} style={{'--office-stage-color':stage.color||'#788493'}}>
    <header className="office-kanban-head"><span className="office-phase-dot"/><div><strong>{stage.name}</strong><small>{stage.hint}</small></div><b>{stage.items.length}</b><button type="button" className="office-kanban-stage-filter" aria-label={'Editar etapa '+stage.name} title={'Editar etapa '+stage.name} onClick={openStageEditor}><Settings2 size={14}/></button></header>
    <div className="office-kanban-stack"><button type="button" className="office-kanban-quickadd" onClick={()=>openNewCard(stage.id)}><Plus size={15}/> Novo card</button>{stage.items.map(x=><article className="office-kanban-card" data-priority={x.priority} key={x.id} draggable={!busy} onDragStart={e=>{setDragged(x.id);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',x.id)}}>
     <div className="office-kanban-line"><GripVertical size={13} aria-hidden="true"/><span>{x.card_type}</span><span className={'office-kanban-priority pr-'+x.priority}>{x.priority}</span><button type="button" className="office-kanban-card-edit" aria-label={'Editar '+x.title} onClick={()=>openEditCard(x)}><Pencil size={13}/></button></div>
     <strong className="office-kanban-card-title">{x.title}</strong>
     <div className="office-kanban-card-fields">
      {x.cliente_nome_snapshot&&<div><small>CLIENTE · FICHA 360°</small><span>{x.cliente_nome_snapshot}</span></div>}
      {x.assigned_to&&<div><small>RESPONSÁVEL</small><span>{x.assigned_to}</span></div>}
      {x.due_on&&<div><small>PRAZO</small><span><CalendarDays size={12}/> {x.due_on}</span></div>}
      {x.description&&<div><small>DESCRIÇÃO</small><span>{x.description.slice(0,180)}</span></div>}
     </div>
     <div className="office-kanban-actions">{idx<columns.length-1&&<button className="inf-btn" type="button" disabled={busy} onClick={()=>move(x.id,columns[idx+1].id)}><ArrowRight size={13}/> Avançar</button>}
      {stage.is_terminal&&<span className="office-hint"><CheckCircle2 size={13}/> Concluído</span>}
      <label className="office-mobile-move"><span>Mover etapa</span><select aria-label={'Mover cartão '+x.title+' para outra etapa'} value={x.stage_id||''} disabled={busy} onChange={e=>move(x.id,e.target.value)}>{stages.map(next=><option key={next.id} value={next.id}>{next.name}</option>)}</select></label></div>
    </article>)}{!stage.items.length&&<div className="office-kanban-empty">Solte um card aqui</div>}</div>
   </section>)}
  </div>}
  <div className="inf-note"><Scale size={14}/> Os procedimentos permanecem no ambiente autorizado do escritório. Cartões vinculados aparecem na Ficha 360° do cliente e no extrato PDF; nenhum vínculo é presumido por nome.</div>
 </main>;
}
export default function OfficeKanban(){return <SecuredWorkspace active="Fluxos (POP)">{({db,session})=><Board db={db} session={session}/>}</SecuredWorkspace>}
