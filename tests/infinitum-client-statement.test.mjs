import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUnifiedDirectory} from '../lib/infinitum-client-directory.mjs';
import {summarizeCommercial} from '../lib/infinitum-commercial.mjs';
import {buildClientStatementPdf} from '../lib/executive-pdf.mjs';
import {loadClientStatementData} from '../lib/infinitum-client-statement.mjs';
const company='org';
test('decorated full names group into reviewable client profile; abbreviated names remain separate',()=>{
 const clients=[{id:'a',empresa_id:company,cliente:'João Pedro da Silva'},{id:'b',empresa_id:company,cliente:'Joao Pedro da Silva 11 99999-0000 (revisional)'},{id:'c',empresa_id:company,cliente:'João Pedro'}];
 const processes=[{id:1,empresa_id:company,cliente:'JOAO PEDRO DA SILVA - SAFRA',cliente_operacao_id:null,vinculo:'sem_vinculo'},{id:2,empresa_id:company,cliente:'JOAO PEDRO DA SILVA - AYMORÉ - (BLOQUEIO DE CONTA)',cliente_operacao_id:null,vinculo:'sem_vinculo'}];
 const directory=buildUnifiedDirectory({company,clients,processes,sales:[{cliente_operacao_id:'b',empresa_id:company,produto:'LAUDO'}]});
 assert.equal(directory.length,2);const full=directory.find(c=>c.historical_id==='a');assert.deepEqual(full.historical_ids.sort(),['a','b']);assert.equal(full.processos_count,2);assert.equal(full.vendas_count,1);assert.ok(full.identityReview);assert.ok(directory.find(c=>c.historical_id==='c'));
});
test('conflicting CPFs prevent merging decorated names',()=>{
 const clients=[{id:'a',empresa_id:company,cliente:'João Pedro da Silva'}];const processes=[{id:1,empresa_id:company,cliente:'João Pedro da Silva - SAFRA',cpf:'11122233344',cliente_operacao_id:null,vinculo:'sem_vinculo'},{id:2,empresa_id:company,cliente:'João Pedro da Silva - AYMORÉ',cpf:'99988877766',cliente_operacao_id:null,vinculo:'sem_vinculo'}];
 assert.equal(buildUnifiedDirectory({company,clients,processes}).length,3);
});
test('chargebacks, reversals and cashback remain separate; unknown amount stays null',()=>{
 const model=summarizeCommercial([{id:'c',vendas:[],negocios:[],receber:[],ocorrencias:[{id:'a',tipo:'chargeback',valor:'100.00',revertido:false,data_evento:'2026-01-01',cliente:'Nome A'},{id:'b',tipo:'chargeback',valor:'50',revertido:true,data_evento:'2026-01-01',cliente:'Nome A'},{id:'c',tipo:'cashback',valor:null,data_evento:'2026-01-01',cliente:'Nome A'}],situacoes:[{situacao:'PAGO os dois'},{situacao:'Pagou entrada'}]}]);
 assert.equal(model.chargeback.count,2);assert.equal(model.chargeback.amount,150);assert.equal(model.chargeback.reversed,50);assert.equal(model.chargeback.clients,1);assert.equal(model.cashback.amount,null);assert.equal(model.paymentStatuses.paid,1);assert.equal(model.paymentStatuses.partial,1);
});
test('client statement is a PDF containing all selected history and court data',()=>{
 const pdf=new TextDecoder().decode(buildClientStatementPdf({cliente:'CLIENTE TESTE',processos:[{id:10,protocolo_ref:'0000001-00.2024.8.26.0100',status:'EM ANDAMENTO'}],vendas:[{produto:'LAUDO',valor_historico_informado:100}],ocorrencias:[{tipo:'chargeback',valor:25}],situacoes:[],negocios:[],receber:[],produtos:['LAUDO']},{attendances:[{titulo:'ATENDIMENTO TESTE',descricao:'Retorno registrado'}],processDetails:[],hearings:[],history:[],scans:[{processo_id:10,state:'partial',attempted_at:'2026-12-08T10:00:00Z',checked_at:'2026-12-08T10:05:00Z',datajud_ok:false,djen_ok:true,source_errors:{datajud:'HTTP 429'},events:[{source:'DJEN',date:'2026-12-07',description:'Publicação preservada'}]}],conflictHistory:[{id:'a',score:75,note:'Divergências recorrentes registradas em atendimento.',assessed_by_name:'Operadora',created_at:'2026-12-08T10:00:00Z'}],warnings:[]}));
 assert.ok(pdf.startsWith('%PDF-1.4'));assert.ok(pdf.includes('4154454E44494D454E544F205445535445'));assert.ok(pdf.includes('373525'));assert.ok(pdf.includes('416C746F'));assert.ok(pdf.includes('4D6F7469766F206F626A657469766F'));assert.ok(pdf.includes('4C6569747572612073616C7661'));assert.ok(pdf.includes('%%EOF'));
});

test('client statement data loads the company-scoped conflict history and complete Hermes snapshot',async()=>{
 const company='org-a',client={id:'h:client-a',empresa_id:company,historical_ids:[],processos:[{id:10,protocolo_ref:'sem CNJ'}]};
 const calls=[];
 const scan={empresa_id:company,processo_id:10,state:'partial',attempted_at:'2026-12-08T10:00:00Z',checked_at:'2026-12-08T10:05:00Z',datajud_ok:false,djen_ok:true,last_datajud_movement_at:null,last_djen_publication_at:'2026-12-07',source_errors:{datajud:'HTTP 429'},events:[],findings:{},datajud_indexed_at:'2026-12-07T12:00:00Z',datajud_updated_at:'2026-12-07T13:00:00Z',tribunal_api_ok:true,tribunal_api_source:'TJSP',tribunal_api_checked_at:'2026-12-08T09:00:00Z'};
 const assessment={id:'assessment-1',empresa_id:company,client_ref:client.id,client_name:'Cliente teste',score:75,note:'Divergências recorrentes registradas em atendimento.',assessed_by_name:'Operadora',created_at:'2026-12-08T10:00:00Z'};
 const db={from(table){
  const filters={},orders=[];let columns='';
  const q={select(value){columns=value;return q},eq(key,value){filters[key]=value;return q},in(key,value){filters[key]=value;return q},order(key){orders.push(key);return q},range(){calls.push({table,columns,filters:{...filters},orders});return Promise.resolve({data:table==='hermes_portfolio_scans'?[scan]:table==='infinitum_avaliacoes_conflito'?[assessment]:[],error:null})}};
  return q;
 }};
 const data=await loadClientStatementData(db,company,client);
 assert.equal(data.conflictHistory.length,1);assert.equal(data.conflictHistory[0].score,75);
 assert.equal(data.scans.length,1);assert.equal(data.scans[0].state,'partial');
 assert.equal(data.scans[0].datajud_ok,false);assert.equal(data.scans[0].djen_ok,true);
 assert.equal(data.scans[0].source_errors.datajud,'HTTP 429');
 assert.ok(calls.some(x=>x.table==='infinitum_avaliacoes_conflito'&&x.filters.empresa_id===company&&Array.isArray(x.filters.client_ref)&&x.filters.client_ref.includes(client.id)));
 assert.ok(calls.some(x=>x.table==='hermes_portfolio_scans'&&x.columns.includes('source_errors')&&x.columns.includes('tribunal_api_checked_at')));
});
