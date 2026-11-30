import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReportSections,executiveSeries} from '../lib/infinitum-report-executive.mjs';
import {loadLexisIntelligence,summarizeLexisSnapshots,toLexisIntelligenceCsv} from '../lib/lexis-intelligence.mjs';
import {fetchCompanyRows} from '../lib/lexis-company-data.mjs';

test('merit audit exposes unclassified closed cases without inventing outcomes',()=>{
 const sections=buildReportSections({merito:{oficial:{encerrados:739,procedentes:0,sem_classificacao:739}}});
 const metrics=sections.find(s=>s.id==='merito').metrics;
 assert.equal(metrics.find(m=>m.label==='Sem classificação judicial registrada')?.value,739);
 assert.equal(metrics.find(m=>m.label==='Procedência identificada')?.value,0);
});
test('daily chronology uses ISO ymd instead of localized weekday, and scope is explicit',()=>{
 const summary=summarizeLexisSnapshots({report:{escopo:{carteira:'individual',historico:'empresa',atividades:'individual',equipe:'restrita'},portfolio:{total:965,baixas:1,cumprimentos:162,procedentes:14},historico:{dias:[{day:'SEG',ymd:'2026-11-30',atendimentos:9}]}}});
 assert.deepEqual(summary.timeline,[{day:'2026-11-30',count:9}]);
 assert.equal(summary.scope.carteira,'individual');
 assert.equal(summary.scope.historico,'empresa');
 assert.equal(summary.headline.cumprimentos,162);
});
test('CSV exports detail sections, daily values and unavailable metrics without zero fabrication',()=>{
 const summary=summarizeLexisSnapshots({report:{escopo:{carteira:'individual'},portfolio:{total:965}}});
 const csv=toLexisIntelligenceCsv(summary,'mes',{sections:[{title:'Auditoria judicial',metrics:[{label:'Sem classificação',value:739},{label:'Indisponível',value:null}]}],daily:[{ymd:'2026-11-30',atendimentos:9,encerramentos:null}]});
 assert.match(csv,/"Sem classificação";"739"/);
 assert.match(csv,/"Indisponível";""/);
 assert.match(csv,/"2026-11-30";"9";""/);
 assert.match(csv,/"individual"/);
});
test('temporary query failure retries the same offset; authorization failure never retries',async()=>{
 let calls=0;
 const records=Array.from({length:7},(_,i)=>({id:i+1}));
 const db={from(){return {select(){return this},eq(){return this},order(){return this},async range(a,b){calls++;if(calls===1)return{error:{code:'57014',message:'canceling statement due to statement timeout'}};return{data:records.slice(a,b+1)}}}}};
 assert.equal((await fetchCompanyRows(db,'processos','id','company',{pageSize:4})).length,7);
 assert.ok(calls>=3);
 let denied=0;
 const authDb={from(){return {select(){return this},eq(){return this},order(){return this},async range(){denied++;return{error:{code:'42501',message:'permission denied'}}}}}};
 await assert.rejects(fetchCompanyRows(authDb,'processos','id','company',{pageSize:4}),/permission denied/);
 assert.equal(denied,1);
});

test('report prefers separate attendance and closure counts without altering the legacy totals',()=>{
 const report={historico:{eventos:878,processos:561,atendimentosEventos:832,atendimentosProcessos:547,encerramentosEventos:46,encerramentosProcessos:33,dias:[{ymd:'2026-11-30',atendimentos:11,processosAtendidos:9,eventosAtendimento:10,encerramentos:2}]}};
 const summary=summarizeLexisSnapshots({report});
 assert.equal(summary.headline.atendimentos,832);
 assert.equal(summary.headline.processosAtendidos,547);
 assert.equal(summary.headline.encerramentosEventos,46);
 assert.equal(summary.headline.eventosAuditados,878);
 assert.equal(summary.timeline[0].count,9);
 const detail=buildReportSections(report).find(s=>s.id==='edicoes').metrics;
 assert.equal(detail.find(m=>m.label==='Atendimentos registrados').value,832);
 assert.equal(detail.find(m=>m.label==='Encerramentos manuais auditados').value,46);
 assert.equal(executiveSeries(report.historico)[0].atendimentos,9);
 assert.equal(executiveSeries(report.historico)[0].encerramentos,2);
 assert.match(toLexisIntelligenceCsv(summary,'mes'),/"Encerramentos manuais auditados";"46"/);
});
test('authorized team metrics follow separately counted attendance events, not closure events',async()=>{
 const profile={auth_user_id:'u1',empresa_id:'company',nome:'Pessoa',cargo:'Supervisor'};
 const report={empresa_id:'company',historico:{atendimentosEventos:8,atendimentosProcessos:5,porUsuario:[{userId:'u1',atendimentosEventos:8,atendimentosProcessos:5}]},equipe:{pessoas:[{userId:'u1',nome:'Pessoa',atendimentos:{eventos:10,processos:7}},{userId:'u2',nome:'Outro',atendimentos:{eventos:2,processos:2}}]}};
 const db={from(){return {select(){return this},eq(){return this},async limit(){return {data:[profile]}}}},async rpc(){return {data:report}}};
 const result=await loadLexisIntelligence(db,'u1',{area:'report'});
 assert.equal(result.report.equipe.pessoas[0].atendimentos.eventos,8);
 assert.equal(result.report.equipe.pessoas[0].atendimentos.processos,5);
 assert.equal(result.report.equipe.pessoas[1].atendimentos.eventos,0);
 assert.equal(report.equipe.pessoas[0].atendimentos.eventos,10);
});

test('company operational report exposes authorized team aggregates without granting supervision',()=>{
 const report={escopo:{carteira:'empresa',historico:'empresa',atividades:'empresa',equipe:'resumo_empresa',supervisao:'restrita',trabalho:'restrito'},portfolio:{total:2741},atividadesRegistradas:{total:1770},atividadesPeriodo:{total:22},equipe:{pessoas:[{userId:'a',nome:'Pessoa A',carteira:{total:965},atividades:{registros:12}},{userId:'b',nome:'Pessoa B',carteira:{total:200},atividades:{registros:10}}]}};
 const summary=summarizeLexisSnapshots({report});
 assert.equal(summary.headline.total,2741);assert.equal(summary.headline.atividadesHistorico,1770);
 assert.equal(summary.headline.atividadesPeriodo,22);assert.equal(summary.headline.atividades,null);
 assert.equal(summary.scope.supervisao,'restrita');assert.equal(summary.scope.trabalho,'restrito');
 assert.equal(summary.team.length,2);
 assert.match(toLexisIntelligenceCsv(summary,'mes'),/"Atividades cadastradas no período";"22"/);
 assert.match(toLexisIntelligenceCsv(summary,'mes'),/"Escopo das investigações internas";"restrito"/);
});
