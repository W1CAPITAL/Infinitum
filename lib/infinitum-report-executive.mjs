// Adaptação dos painéis do /report do LexisPredict ao snapshot autenticado.
const list=x=>Array.isArray(x)?x:[];
const num=x=>x==null||typeof x==='boolean'||String(x).trim()===''||!Number.isFinite(Number(x))?null:Number(x);
const fmt=x=>num(x)==null?'indisponível':num(x).toLocaleString('pt-BR');
const metric=(label,v)=>({label,value:num(v)});
const fields=(source,entries)=>entries.map(([label,key])=>metric(label,source?.[key]));
const availableMetrics=metrics=>metrics.filter(({value})=>value!==null);
export function buildReportSections(report={}){
 const official=report.merito?.oficial;
 const hasOfficialAudit=Boolean(official)&&num(official.registros_auditados)!==0;
 const results=hasOfficialAudit?official:null;
 const registered=report.merito?.cadastroEncerrados;
 const outcomes=report.desfechos;
 const hasRecordedOutcomes=Boolean(outcomes)&&num(outcomes.registros_classificados)!==0;
 const outcomeMetrics=hasRecordedOutcomes
  ? fields(outcomes,[['Outras saídas formais','outros_formais'],['Cumprimento encerrado indicado','cumprimentos_encerrados_indicados'],['Relatos de recebimento','recebimento_relatado'],['Sem comprovante no registro','sem_comprovacao_recebimento'],['Falta de retorno mencionada','falta_retorno_mencionada']])
  : fields(report.merito,[
     ['Cumprimentos ativos indicados','cumprimentosAtivos'],
     ['Cumprimentos encerrados indicados','cumprimentosEncerrados'],
     ['Cumprimentos com providência pendente','cumprimentosPendentes'],
     ['Cumprimentos a revisar','cumprimentosRevisar']
    ]);
 const r=report.retorno,c=report.encerramentos,w=report.trabalho,h=report.historico;
 const operational=report.trabalhoOperacional;
 const closureFields=report.escopo?.encerramentos==='operacional'
  ? [['Permanecem encerrados','manuaisPermanecemEncerrados']]
  : [['Permanecem encerrados','manuaisPermanecemEncerrados'],['Encerramentos administrativos de teste','testesAdministrativos'],['Testes com reversão','testesRevertidos'],['Testes sem reversão registrada','testesSemReversao']];
 const workTitle=w?'Investigações, auditorias e atividades internas':'Atividades operacionais da equipe';
 const workRows=(source)=>list(source?.porUsuario).map(x=>[x.nome,num(x.registros),num(x.processos)]);
 const workCategories=(source)=>list(source?.porCategoria).map(x=>[String(x.categoria||'Não informado').replaceAll('_',' '),num(x.registros),num(x.processos)]);
 const workColumns=['Tipo de trabalho','Registros','Processos'];
 const workPeople=['Responsável','Registros','Processos'];
 const sections=[
  {id:'merito',title:'Resultado judicial dos processos encerrados',subtitle:'Auditoria judicial · CNJ / DataJud',
   note:hasOfficialAudit?'Classificações encontradas na auditoria registrada. Use a decisão e o andamento mais recente para confirmar o resultado definitivo.':'Sem classificações de auditoria judicial registradas para este recorte. Consulte o cadastro do CRM para ver as indicações disponíveis.',
   metrics:availableMetrics([
    metric('Encerrados no CRM',official?.encerrados??report.portfolio?.encerrados),
    ...fields(results,[['Procedência identificada','procedentes'],['Procedência parcial identificada','parciais'],['Improcedência identificada','improcedentes'],['Resultados divergentes','divergentes'],['Sem mérito','sem_merito'],['Acordos','acordos'],['Iniciais indeferidas','indeferimentos'],['Distribuição cancelada','cancelamentos'],['Desistência','desistencias'],['Abandono','abandonos'],['A esclarecer','nao_determinados'],['Não localizados','nao_localizados']]),
    metric('Sem classificação judicial registrada',official?.sem_classificacao)
   ])},
  ...(registered?[{id:'merito-cadastro',title:'Classificações no cadastro do CRM',subtitle:'Índice compartilhado com o LexisPredict · processos encerrados',
   note:'Indicações do cadastro, sujeitas a validação na decisão judicial.',
   metrics:fields(registered,[['Procedência cadastrada','procedentes'],['Procedência parcial cadastrada','parciais'],['Improcedência cadastrada','improcedentes'],['Resultados divergentes no cadastro','divergentes'],['Sem classificação no cadastro','sem_indicador']])}]:[]),
  {id:'desfechos',title:'Desfechos e cumprimento',subtitle:hasRecordedOutcomes?'Informações registradas na carteira':'Indicadores de cumprimento na carteira atual',
   note:hasRecordedOutcomes?'Relatos de recebimento exigem conferência de comprovante.':'Sem registro estruturado de recebimentos e outros desfechos neste recorte.',
   metrics:availableMetrics(outcomeMetrics)},
  {id:'retornos',title:'Retornos dos processos ativos',subtitle:'Acompanhamento da carteira',
   note:'Vencidos são processos com retorno agendado cuja data já passou. O tempo desde o último contato é um indicador de acompanhamento da carteira.',
   metrics:[metric('Retornos vencidos',report.portfolio?.vencidos),...fields(r,[['Sem retorno há 30 dias ou mais','semRetornoLongo'],['Nunca tiveram retorno registrado','nuncaRegistrado'],['Último retorno antigo (30+ dias)','antigos']])]},
  {id:'encerramentos',title:'Encerramentos registrados no período',subtitle:'Auditoria das ações manuais',
   note:report.escopo?.encerramentos==='operacional'?'A visão operacional mostra as ações manuais e a situação atual dos processos.':'Ações repetidas do mesmo processo contam como eventos. Testes administrativos têm contagem própria.',
   metrics:[metric('Processos encerrados manualmente',c?.processosManuais??h?.encerramentosProcessos),metric('Encerramentos manuais registrados',c?.encerramentosManuais??h?.encerramentosEventos),...(c?fields(c,closureFields):[])],
   ...(c?{columns:['Responsável','Processos','Eventos','Ainda encerrados'],rows:list(c.porUsuario).map(x=>[x.nome,num(x.processos),num(x.eventos),num(x.permanecemEncerrados)])}:{})},
  {id:'trabalho',title:workTitle,subtitle:'Trabalho cadastrado no período',
   note:w?'Os indicadores de trabalho interno e de contato com o cliente têm fontes distintas.':'As investigações internas ficam disponíveis na supervisão.',
   metrics:w?fields(w,[['Registros de trabalho interno','registros'],['Processos distintos analisados','processosDistintos'],['Contatos confirmados','comContatoConfirmado'],['Testes internos em lote','testes'],['Testes com reversão','testesRevertidos']]):[
    metric('Atividades cadastradas no período',report.atividadesPeriodo?.total),
    ...(operational?fields(operational,[['Atividades fora do atendimento','registros'],['Processos vinculados às atividades','processosDistintos'],['Atividades com contato declarado','comContatoConfirmado']]):[])
   ],
   ...((w||operational)?{columns:workColumns,rows:workCategories(w||operational),secondary:{columns:workPeople,rows:workRows(w||operational)}}:{})},
  {id:'edicoes',title:'Atendimentos e edições auditadas',subtitle:'Histórico do período selecionado',
   note:'Os eventos de edição e de atendimento e o total de processos distintos são indicadores independentes.',
   metrics:[metric('Processos atendidos',h?.atendimentosProcessos??h?.processos),metric('Atendimentos registrados',h?.atendimentosEventos??h?.eventos),metric('Encerramentos manuais auditados',h?.encerramentosEventos),metric('Processos encerrados manualmente',h?.encerramentosProcessos),...fields(h?.edicoes,[['Processos editados','processos'],['Editados hoje','hoje'],['Eventos de edição','eventos']])]}
 ];
 return sections;
}
export function executiveSeries(history={}){
 const byDay=new Map(),has=Array.isArray(history.porUsuarioDia);
 if(has)for(const row of history.porUsuarioDia){const day=String(row.ymd||row.day||'');const n=num(row.encerramentos);if(n==null)byDay.set(day,null);else if(byDay.get(day)!==null)byDay.set(day,(byDay.get(day)||0)+n);}
 return list(history.dias).map(d=>{const ymd=String(d.ymd||d.day||'');return {ymd,atendimentos:num(d.processosAtendidos??d.atendimentos),encerramentos:num(d.encerramentos)??(has?(byDay.has(ymd)?byDay.get(ymd):0):null),...(d.eventosAtendimento!=null?{eventosAtendimento:num(d.eventosAtendimento)}:{})}}).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.ymd)).sort((a,b)=>a.ymd.localeCompare(b.ymd));
}
export function reportDistribution(h={}){
 const total=num(h.total),a=num(h.ativos),c=num(h.encerrados);
 if(total==null||a==null||c==null||total<0||a<0||c<0||a+c>total)return null;
 return [{label:'Ativos',value:a,color:'#0c9b91'},{label:'Encerrados no CRM',value:c,color:'#6267bc'},{label:'Outros estados',value:total-a-c,color:'#bfc5d1'}];
}
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function answerReportQuestion(question,model,sections){
 const q=norm(question),h=model?.headline||{},people=list(model?.team);
 if(!q)return 'Digite uma pergunta sobre os dados deste relatório.';
 const exact=people.filter(p=>norm(p.nome).length>2&&q.includes(norm(p.nome)));
 const matching=exact.length?exact:people.filter(p=>{const first=norm(p.nome).split(/\s+/)[0];return first.length>2&&q.split(/\W+/).includes(first)});
 if(matching.length>1)return 'Há mais de um colaborador com esse nome. Informe o nome completo.';
 if(matching.length===1){const p=matching[0];return p.nome+': '+fmt(p.atendimentos?.eventos)+' registros de atendimento, '+fmt(p.atendimentos?.processos)+' processos atendidos, '+fmt(p.edicoes?.processos)+' processos editados, '+fmt(p.encerramentos?.processos)+' encerramentos e '+fmt(p.atividades?.registrosTotal)+' atividades cadastradas no histórico. Essas fontes não devem ser somadas.'}
 const describe=id=>{
  const section=list(sections).find(x=>x.id===id);
  if(!section)return 'Dados indisponíveis.';
  const summary=section.metrics.map(m=>m.label+': '+fmt(m.value)).join('; ');
  return [summary?section.title+': '+summary+'.':section.title+'.',section.note].filter(Boolean).join(' ');
 };
 if(/prioridade|atencao|risco|vencid|atrasad/.test(q))return 'Vencidos no CRM: '+fmt(h.vencidos)+'. '+describe('retornos')+' '+describe('merito');
 if(/merito|sentenca|proceden|julgamento/.test(q))return describe('merito')+(list(sections).some(s=>s.id==='merito-cadastro')?' '+describe('merito-cadastro'):'');
 if(/encerr|cumprimento/.test(q))return describe('encerramentos')+' '+describe('desfechos');
 if(/investig|auditor|trabalho|atividad/.test(q))return describe('trabalho')+' Atividades cadastradas no histórico: '+fmt(h.atividadesHistorico)+'.';
 if(/retorno/.test(q))return describe('retornos');
 if(/atend|edit|produtiv/.test(q))return describe('edicoes');
 return 'Carteira disponível: '+fmt(h.total)+' processos; ativos: '+fmt(h.ativos)+'; encerrados: '+fmt(h.encerrados)+'. Atendimentos no período: '+fmt(h.atendimentos)+'. Consulte também mérito, encerramentos, auditorias, retornos ou o nome de um colaborador. Respostas limitadas aos dados desta consulta.';
}
