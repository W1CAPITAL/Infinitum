export const DEFAULT_WORKFLOW_STAGES=Object.freeze([
 {stage_key:'entrada',name:'Entrada',hint:'Novas demandas',sort_order:10,color:'#E35D6A',is_terminal:false},
 {stage_key:'triagem',name:'Triagem',hint:'Conferência inicial',sort_order:20,color:'#18A8BC',is_terminal:false},
 {stage_key:'producao',name:'Produção',hint:'Trabalho jurídico',sort_order:30,color:'#3977E8',is_terminal:false},
 {stage_key:'revisao',name:'Revisão',hint:'Aprovação humana',sort_order:40,color:'#788493',is_terminal:false},
 {stage_key:'concluido',name:'Concluído',hint:'Atividade encerrada',sort_order:50,color:'#78B82A',is_terminal:true}
]);
export function createWorkflowStageKey(name,existingKeys=[]){
 const base=String(name??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,48)||'etapa';
 const used=new Set((existingKeys||[]).map(x=>String(x)));
 if(!used.has(base))return base;
 let suffix=2,key=base+'_'+suffix;
 while(used.has(key)){suffix++;key=base+'_'+suffix}
 return key;
}
export function buildWorkflowColumns(stages=[],cards=[]){
 const ordered=[...(stages||[])].sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0)||String(a.name||'').localeCompare(String(b.name||''),'pt-BR'));
 return ordered.map(stage=>({...stage,key:stage.stage_key,items:(cards||[]).filter(card=>{
  if(card.stage_id!=null)return String(card.stage_id)===String(stage.id);
  return String(card.stage||'')===String(stage.stage_key||'');
 })}));
}
export function workflowCardCountByStage(stages=[],cards=[]){
 return buildWorkflowColumns(stages,cards).map(stage=>({id:stage.id,name:stage.name,count:stage.items.length}));
}
