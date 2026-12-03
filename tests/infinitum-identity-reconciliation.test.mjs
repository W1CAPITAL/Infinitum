import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUnifiedDirectory,directoryMatches} from '../lib/infinitum-client-directory.mjs';
const company='org';
const client=(id,cliente)=>({id,cliente,empresa_id:company});
const proc=(id,cliente,cpf,telefone,owner=null)=>({id,empresa_id:company,cliente,cpf,telefone,cliente_operacao_id:owner,vinculo:owner?'nome_exato':'sem_vinculo'});
const sale=(id,linha,produto)=>({empresa_id:company,cliente_operacao_id:id,linha_origem:linha,aba_origem:'Vendas',ordem_origem:linha,produto,valor_bruto_informado:100});
const decision=(id,principal_ref,alias_ref,decisao='vincular',extra={})=>({id,empresa_id:company,principal_ref,alias_ref,decisao,motivo:'Conferência documental registrada',...extra});
test('an abbreviated name is a candidate, never an automatic merger without independent identity evidence',()=>{
 const directory=buildUnifiedDirectory({company,clients:[client('a','Leonardo Lima Fonseca'),client('b','Leonardo Lima'),client('c','Leonardo Lima Ferreira')],sales:[sale('a',1,'LAUDO'),sale('b',2,'CITAÇÃO')]});
 assert.equal(directory.length,3);
 const short=directory.find(c=>c.historical_id==='b');
 assert.equal(short.identityCandidates.length,2);
 assert.equal(short.vendas_count,1);
 assert.ok(short.identityCandidates.every(c=>c.basis==='Nome abreviado'&&c.id!==short.id));
});
test('a documented decision unifies the profile without dropping distinct source records; alias search works',()=>{
 const input={company,clients:[client('a','Leonardo Lima Fonseca'),client('b','Leonardo Lima')],sales:[sale('a',1,'LAUDO'),sale('b',2,'CITAÇÃO'),sale('b',3,'QUITAÇÃO')],processes:[proc(1,'Leonardo Lima Fonseca',null,null,'a')],supplements:[{id:'s1',empresa_id:company,cliente_operacao_id:'b',cliente:'Leonardo Lima',tipo:'seguro',valor:100}],decisions:[decision('d','h:a','h:b')]};
 const result=buildUnifiedDirectory(input);
 assert.equal(result.length,1);assert.equal(result[0].historical_id,'a');assert.equal(result[0].vendas_count,3);assert.equal(result[0].processos_count,1);assert.equal(result[0].complementos.length,1);assert.equal(result[0].identityDecisions.length,1);assert.ok(directoryMatches(result[0],'Leonardo Lima'));
 assert.equal(buildUnifiedDirectory({...input,decisions:[decision('d','h:a','h:b','vincular',{revogado_em:'2026-12-03'})]}).length,2);
});
test('explicit separation suppresses the suggested match and blocks automatic merge even with shared evidence',()=>{
 const input={company,clients:[client('a','Ana Maria da Silva'),client('b','Ana Maria Silva')],processes:[proc(1,'Ana Maria da Silva','52998224725','11999998888','a'),proc(2,'Ana Maria Silva','52998224725','11999998888','b')],decisions:[decision('d','h:a','h:b','separar')]};
 const result=buildUnifiedDirectory(input);assert.equal(result.length,2);assert.ok(result.every(c=>!c.identityCandidates.length));
});
test('verified CPF merges compatible spelling variants and retains all process and sale IDs',()=>{
 const input={company,clients:[client('a','Ana Maria da Silva'),client('b','Ana Maria Silva')],processes:[proc(1,'Ana Maria da Silva','52998224725',null,'a'),proc(2,'Ana Maria Silva','52998224725',null,'b')],sales:[sale('a',1,'LAUDO'),sale('b',2,'LAUDO')]};
 const result=buildUnifiedDirectory(input);assert.equal(result.length,1);assert.equal(result[0].processos_count,2);assert.equal(result[0].vendas_count,2);assert.ok(result[0].identityEvidence.some(e=>/CPF/.test(e.evidencia)));
});
test('conflicting documents and cross-company decisions cannot combine records',()=>{
 const input={company,clients:[client('a','Ana Maria da Silva'),client('b','Ana Maria Silva')],processes:[proc(1,'Ana Maria da Silva','52998224725','11999998888','a'),proc(2,'Ana Maria Silva','11144477735','11999998888','b')],decisions:[decision('d','h:a','h:b'),decision('e','h:a','h:b','vincular',{empresa_id:'other'})]};
 const result=buildUnifiedDirectory(input);assert.equal(result.length,2);assert.ok(result.every(c=>c.identityCandidates.some(s=>s.blocked)));
});
test('process-only and supplemental entries can be linked by their stable source reference',()=>{
 const result=buildUnifiedDirectory({company,clients:[client('a','Ana Maria da Silva')],processes:[proc(17,'Ana Silva',null,null)],supplements:[{id:'s1',empresa_id:company,cliente:'Ana Silva',tipo:'seguro'}],decisions:[decision('d1','h:a','p:17'),decision('d2','h:a','s:s1')]});
 assert.equal(result.length,1);assert.equal(result[0].processos_count,1);assert.equal(result[0].complementos.length,1);
});
test('a joint name and a family suffix are not automatically merged by a shared phone',()=>{
 const result=buildUnifiedDirectory({company,clients:[client('a','José Pedro Silva'),client('b','José Pedro Silva Filho'),client('c','José Pedro Silva / Maria')],processes:[proc(1,'José Pedro Silva',null,'11999998888','a'),proc(2,'José Pedro Silva Filho',null,'11999998888','b'),proc(3,'José Pedro Silva / Maria',null,'11999998888','c')]});
 assert.equal(result.length,3);
});
