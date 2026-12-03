import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUnifiedDirectory} from '../lib/infinitum-client-directory.mjs';
import {summarizeCommercial} from '../lib/infinitum-commercial.mjs';
import {buildClientStatementPdf} from '../lib/executive-pdf.mjs';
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
 const pdf=new TextDecoder().decode(buildClientStatementPdf({cliente:'CLIENTE TESTE',processos:[{protocolo_ref:'0000001-00.2024.8.26.0100',status:'EM ANDAMENTO'}],vendas:[{produto:'LAUDO',valor_historico_informado:100}],ocorrencias:[{tipo:'chargeback',valor:25}],situacoes:[],negocios:[],receber:[],produtos:['LAUDO']},{attendances:[{titulo:'ATENDIMENTO TESTE',descricao:'Retorno registrado'}],processDetails:[],hearings:[],history:[],scans:[],warnings:[]}));
 assert.ok(pdf.startsWith('%PDF-1.4'));assert.ok(pdf.includes('4154454E44494D454E544F205445535445'));assert.ok(pdf.includes('%%EOF'));
});
