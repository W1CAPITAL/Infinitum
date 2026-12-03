import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUnifiedDirectory, recordsForClient} from '../lib/infinitum-client-directory.mjs';
const org='empresa-a';
const clients=[{id:'c1',empresa_id:org,cliente:'João da Silva'},{id:'c2',empresa_id:org,cliente:'Maria Santos'}];
const sales=[{cliente_operacao_id:'c1',empresa_id:org,produto:'LAUDO',linha_origem:1,valor_bruto_informado:500},{cliente_operacao_id:'c1',empresa_id:org,produto:'LAUDO',linha_origem:2,valor_bruto_informado:500},{cliente_operacao_id:'c1',empresa_id:org,produto:'QUITAÇÃO',linha_origem:3,valor_bruto_informado:1000}];
test('one client row preserves all source sales, even identical amounts and products',()=>{
 const x=buildUnifiedDirectory({company:org,clients,sales,processes:[]});
 assert.equal(x.length,2);
 const c=x.find(r=>r.id==='h:c1');assert.equal(c.vendas_count,3);
 assert.deepEqual(c.produtos,['LAUDO','QUITAÇÃO']);
 assert.equal(recordsForClient(c,sales).length,3);
});
test('name association uses exact normalized full name, not substrings or other companies',()=>{
 const x=buildUnifiedDirectory({company:org,clients,sales,processes:[{id:1,empresa_id:org,cliente:'JOAO DA SILVA',produtos:'CERTIDÃO'},{id:2,empresa_id:org,cliente:'João da Silva Júnior'},{id:3,empresa_id:'empresa-b',cliente:'João da Silva'}]});
 const c=x.find(r=>r.id==='h:c1');assert.deepEqual(c.processos.map(p=>p.id),[1]);assert.equal(c.processos[0].vinculo,'nome_exato');assert.ok(c.produtos.includes('CERTIDÃO'));assert.ok(x.some(r=>r.processos.some(p=>p.id===2)));assert.ok(!x.some(r=>r.processos.some(p=>p.id===3)));
});
test('conflicting documents or homonyms are never silently grouped as a historical identity',()=>{
 const x=buildUnifiedDirectory({company:org,clients,sales,processes:[{id:1,empresa_id:org,cliente:'Maria Santos',cpf:'11122233344'},{id:2,empresa_id:org,cliente:'Maria Santos',cpf:'99988877766'}]});
 assert.equal(x.find(r=>r.id==='h:c2').processos.length,0);
 assert.equal(x.filter(r=>r.processos.length).length,2);
});
test('joint names are not split to guess identities',()=>{
 const x=buildUnifiedDirectory({company:org,clients:[{id:'c3',empresa_id:org,cliente:'Maria Santos / Joana'}],sales:[],processes:[{id:5,empresa_id:org,cliente:'Maria Santos'}]});
 assert.equal(x.find(r=>r.id==='h:c3').processos.length,0);
});
