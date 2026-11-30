// Leitura autenticada dos snapshots do LexisPredict, dentro do INFINITUM.
// Nunca recebe empresa fornecida por URL, cliente ou filtro: identifica pelo
// vínculo auth_user_id e compara com o tenant retornado pela RPC.
import {resolveCompanyAccess} from './lexis-shared-portfolio.mjs';

export const LEXIS_PERIODS=Object.freeze([
 {id:'esta_semana',label:'Esta semana'},
 {id:'semana_passada',label:'Semana passada'},
 {id:'mes',label:'Mês atual'}
]);
const periodIds=new Set(LEXIS_PERIODS.map(p=>p.id));
const object=x=>Boolean(x)&&typeof x==='object'&&!Array.isArray(x);
const number=x=>x==null||(typeof x==='string'&&x.trim()==='')||typeof x==='boolean'||!Number.isFinite(Number(x))?null:Number(x);
const list=x=>Array.isArray(x)?x:[];
const safeString=x=>String(x??'').slice(0,200);
const errorText=(r,name)=>name+': '+String(r?.error?.message||'resposta indisponível').slice(0,180);
function checkSnapshot(response,name,empresa){
 if(response?.error){
  if(response.error?.code==='42501'||/permission denied|somente supervisor|não autorizado|not authorized/i.test(response.error.message||''))
   throw Error(name+': permissão negada. Supervisão exige perfil Supervisor ou Superadmin da empresa.');
  throw Error(errorText(response,name));
 }
 if(!object(response?.data))throw Error(name+': nenhum indicador foi devolvido; não é possível exibir totais.');
 if(response.data.empresa_id!==empresa)throw Error(name+': empresa do resultado não corresponde à sessão autenticada.');
 return response.data;
}
// Os totais históricos são distintos dos indicadores de trabalho no período.
function enrichReport(report){
 if(!Array.isArray(report.equipe?.pessoas))return report;
 const totals=report.atividadesRegistradas;
 const activityAvailable=object(totals)&&Array.isArray(totals.porResponsavel);
 const byUser=new Map(list(totals?.porResponsavel).filter(object).map(row=>[String(row.userId),row]));
 const h=report.historico||{},attendanceRows=list(h.porUsuario).filter(object);
 const separate=number(h.atendimentosEventos)!=null&&Array.isArray(h.porUsuario)
   &&attendanceRows.length===h.porUsuario.length
   &&attendanceRows.every(row=>row.userId!=null&&number(row.atendimentosEventos)!=null&&number(row.atendimentosProcessos)!=null)
   &&attendanceRows.reduce((s,row)=>s+number(row.atendimentosEventos),0)===number(h.atendimentosEventos);
 const attendanceByUser=new Map(attendanceRows.map(row=>[String(row.userId),row]));
 return {...report,equipe:{...report.equipe,pessoas:report.equipe.pessoas.map(person=>{
  const row=byUser.get(String(person.userId)),attendance=attendanceByUser.get(String(person.userId));
  const activities=activityAvailable?{...person.atividades,
   registrosTotal:row?number(row.registros):0,processosTotal:row?number(row.processos):0,
   contatosMarcadosTotal:row?number(row.contatosMarcados):0,semReferenciaTotal:row?number(row.semReferencia):0
  }:person.atividades;
  return {...person,atividades:activities,
   atendimentos:separate?{...person.atendimentos,eventosAuditados:number(person.atendimentos?.eventos),processosAuditados:number(person.atendimentos?.processos),
    eventos:attendance?number(attendance.atendimentosEventos):0,processos:attendance?number(attendance.atendimentosProcessos):0}:person.atendimentos};
 })}};
}
export async function loadLexisIntelligence(db,userId,{period='mes',area='report'}={}){
 if(!db||!userId)throw Error('Sessão autenticada necessária.');
 if(!periodIds.has(period))throw Error('Período inválido.');
 if(!['report','supervision'].includes(area))throw Error('Área inválida.');
 const {data:profiles,error:profileError}=await db.from('usuarios')
  .select('auth_user_id,empresa_id,nome,cargo,role').eq('auth_user_id',userId).limit(2);
 if(profileError)throw Error('Não foi possível verificar a empresa: '+String(profileError.message||profileError).slice(0,180));
 const profile=resolveCompanyAccess(profiles||[],userId);
 if(!profile)throw Error('Sem vínculo único com uma empresa autorizada.');
 // As RPCs já resolvem empresa e funções no Supabase com auth.uid().
 // Sem service_role, sem parâmetros p_empresa e sem acesso a outra empresa.
 if(area==='report'){
  const result=await db.rpc('lexis_desktop_relatorio_snapshot',{p_periodo:period,p_owner:null});
  return {report:enrichReport(checkSnapshot(result,'Relatório',profile.empresa_id)),supervision:null,
   companyId:profile.empresa_id,warnings:[]};
 }
 // Esta triagem evita chamadas sabidamente negadas; a RPC continua sendo a autoridade.
 const roleKnown=Object.hasOwn(profile,'cargo')||Object.hasOwn(profile,'role');
 if(roleKnown&&!/(super\s*admin|supervisor|supervis[aã]o)/i.test(String(profile.cargo??'')+' '+String(profile.role??'')))
  throw Error('Supervisão: permissão negada. Acesso exclusivo de Supervisor ou Superadmin da empresa.');
 const s=await db.rpc('lexis_desktop_supervisao_snapshot',{p_periodo:period});
 // Só consulta os relatórios complementares após verificar a autorização no banco.
 const supervision=checkSnapshot(s,'Supervisão',profile.empresa_id);
 let report=null,warnings=[];
 try{const r=await db.rpc('lexis_desktop_relatorio_snapshot',{p_periodo:period,p_owner:null});report=enrichReport(checkSnapshot(r,'Relatório',profile.empresa_id));}
 catch(error){warnings=[String(error?.message||error).slice(0,190)];}
 return {supervision,report,companyId:profile.empresa_id,warnings};
}
const analysisFields=['totalRegistros','processosAnalisados','processosComTrabalho','atendidosInternamenteNoPeriodo','auditoriaSistemica','auditoriaDocumental','triagemReplicaProvas','dossiesIndividuais','investigacoesExternas','projetos','tarefasConcluidas','tarefasConcluidasPeriodo','contatosDeclaradosPeriodo'];
export function summarizeLexisSnapshots({report=null,supervision=null}={}){
 const current=object(supervision?.carteira)?supervision.carteira:
  object(report?.portfolio)?report.portfolio:{};
 const history=object(report?.historico)?report.historico:{};
 const activity=object(supervision?.atividade)?supervision.atividade:{};
 const rawAnalysis=object(supervision?.analises)?supervision.analises:null;
 const analysis=rawAnalysis?{...Object.fromEntries(analysisFields.map(key=>[key,number(rawAnalysis[key])])),tarefasPorPessoa:list(rawAnalysis.tarefasPorPessoa).filter(object).map(x=>({nome:safeString(x.nome||'Responsável não identificado'),total:number(x.total),periodo:number(x.periodo)}))}:null;
 const team=list(report?.equipe?.pessoas).filter(object).map(x=>({
  userId:safeString(x.userId),nome:safeString(x.nome||'Responsável'),
  cargo:safeString(x.cargo||''),carteira:object(x.carteira)?x.carteira:{},
  atendimentos:object(x.atendimentos)?x.atendimentos:{},
  edicoes:object(x.edicoes)?x.edicoes:{},
  encerramentos:object(x.encerramentos)?x.encerramentos:{},
  atividades:object(x.atividades)?x.atividades:{},
  trabalho:object(x.trabalho)?x.trabalho:{}
 }));
 const timeline=list(history.dias).filter(object).map(x=>({
  day:safeString(x.ymd||x.day),count:number(x.processosAtendidos??x.atendimentos)
 })).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.day)).sort((a,b)=>a.day.localeCompare(b.day));
 const sortValues=xs=>list(xs).filter(object).map(x=>({
  label:safeString(x.label||'Sem identificação'),count:number(x.value)
 })).filter(x=>x.count!==null).sort((a,b)=>b.count-a.count);
 return {
  headline:{
   total:number(current.total??report?.portfolio?.total),
   ativos:number(current.ativos??report?.portfolio?.ativos),
   encerrados:number(current.encerrados??report?.portfolio?.encerrados),
   vencidos:number(current.vencidos??report?.portfolio?.vencidos),
   novidades:number(current.novidades??report?.portfolio?.novidades),
   semRetorno:number(current.semRetorno??report?.retorno?.nuncaRegistrado),
   atendimentos:number(history.atendimentosEventos??history.eventos),processosAtendidos:number(history.atendimentosProcessos??history.processos),
   encerramentosEventos:number(history.encerramentosEventos),encerramentosProcessos:number(history.encerramentosProcessos),
   eventosAuditados:number(history.eventos),processosAuditados:number(history.processos),
   atividades:number(report?.trabalho?.registros),atividadesPeriodo:number(report?.atividadesPeriodo?.total),atividadesHistorico:number(report?.atividadesRegistradas?.total),edicoes:number(activity.edicoesEventos??history.edicoes?.eventos),
   cumprimentos:number(current.cumprimento??current.cumprimentos),
   baixas:number(current.baixas),procedentesCadastrados:number(current.procedentes),semClassificacaoJudicial:number(report?.merito?.oficial?.sem_classificacao)
  },
  scope:{carteira:report?.escopo?.carteira??(supervision?'empresa':null),historico:report?.escopo?.historico??null,atividades:report?.escopo?.atividades??null,equipe:report?.escopo?.equipe??null,supervisao:report?.escopo?.supervisao??(report?.escopo?.equipe==='restrita'?'restrita':null),trabalho:report?.escopo?.trabalho??null},
  analysis,timeline,team,statuses:sortValues(supervision?.carteira?.porStatus),
  tribunals:sortValues(supervision?.carteira?.porTribunal),
  byUser:list(supervision?.carteira?.porUsuario).filter(object),
  source:{consultadoEm:current.consultadoEm||report?.historico?.atualizadoEm||null,
   periodo:history.periodo||report?.equipe?.periodo||null,atendimentosSeparados:number(history.atendimentosEventos)!=null&&number(history.atendimentosProcessos)!=null}
 };
}
function csvCell(v){
 const raw=v==null?'':String(v);
 const protectedValue=/^[\s]*[=+@\-]/.test(raw)?"'"+raw:raw;
 return '"'+protectedValue.replace(/"/g,'""')+'"';
}
export function toLexisIntelligenceCsv(snapshot,period,{sections=[],daily=[],warnings=[]}={}){
 const lines=[['Indicador','Valor']];
 const h=snapshot?.headline||{};
 for(const [label,key] of [['Total de processos','total'],['Processos ativos','ativos'],['Encerrados','encerrados'],
  ['Vencidos','vencidos'],['Novidades','novidades'],['Sem retorno registrado','semRetorno'],
  ['Atendimentos no período','atendimentos'],['Processos atendidos','processosAtendidos'],['Encerramentos manuais auditados','encerramentosEventos'],['Processos encerrados manualmente','encerramentosProcessos'],['Eventos auditados combinados','eventosAuditados'],['Processos distintos com eventos auditados','processosAuditados'],
  ['Trabalho interno auditado','atividades'],['Atividades cadastradas no período','atividadesPeriodo'],['Atividades · histórico completo','atividadesHistorico'],['Edições auditadas','edicoes'],['Cumprimentos ativos indicados','cumprimentos'],['Baixas no tribunal','baixas'],['Procedência no cadastro (não oficial)','procedentesCadastrados'],['Sem classificação judicial registrada','semClassificacaoJudicial']]){
  lines.push([label,h[key]??'']);
 }
 if(snapshot?.analysis){
  lines.push(['Processos analisados',snapshot.analysis.processosAnalisados??''],['Registros analíticos',snapshot.analysis.totalRegistros??''],['Tarefas concluídas · histórico',snapshot.analysis.tarefasConcluidas??''],['Tarefas concluídas · período',snapshot.analysis.tarefasConcluidasPeriodo??'']);
  lines.push([],['Responsável','Tarefas no histórico','Tarefas no período']);
  for(const row of snapshot.analysis.tarefasPorPessoa)lines.push([row.nome,row.total??'',row.periodo??'']);
 }
 lines.push(['Período',period],['Consulta',snapshot?.source?.consultadoEm??''],['Escopo da carteira',snapshot?.scope?.carteira??''],['Escopo dos atendimentos',snapshot?.scope?.historico??''],['Escopo das atividades',snapshot?.scope?.atividades??''],['Detalhamento da equipe',snapshot?.scope?.equipe??''],['Escopo das investigações internas',snapshot?.scope?.trabalho??'']);
 if(snapshot?.source?.atendimentosSeparados===false)lines.push(['Critério histórico','O total legado pode incluir encerramentos manuais.']);
 for(const warning of list(warnings))lines.push(['Aviso de fonte',warning]);
 if(list(daily).length){lines.push([],['Data','Processos atendidos no dia','Encerramentos manuais','Eventos de atendimento']);for(const d of daily)lines.push([d.ymd,d.atendimentos??'',d.encerramentos??'',d.eventosAtendimento??'']);}
 for(const section of list(sections)){lines.push([],[section.title,'Valor']);for(const metric of list(section.metrics))lines.push([metric.label,metric.value??'']);for(const table of [section,section.secondary].filter(Boolean)){if(list(table.rows).length){lines.push(list(table.columns));for(const row of table.rows)lines.push(row.map(v=>v??''));}}if(section.note)lines.push(['Metodologia',section.note]);}
 lines.push([],['Responsável','Carteira','Atendimentos registrados','Processos atendidos','Encerramentos','Edições','Atividades no período','Atividades no histórico']);
 for(const person of snapshot?.team||[]){
  lines.push([person.nome,person.carteira?.total??'',person.atendimentos?.eventos??'',person.atendimentos?.processos??'',person.encerramentos?.processos??'',person.edicoes?.processos??'',person.atividades?.registros??'',person.atividades?.registrosTotal??'']);
 }
 // BOM keeps pt-BR accents in spreadsheet viewers; values remain quoted and
 // dangerous leading spreadsheet formula characters are neutralized.
 return '\uFEFF'+lines.map(values=>values.map(csvCell).join(';')).join('\r\n');
}
