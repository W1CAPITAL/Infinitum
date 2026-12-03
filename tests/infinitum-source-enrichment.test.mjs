import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUnifiedDirectory} from '../lib/infinitum-client-directory.mjs';
import {summarizeCommercial, saleDisplay} from '../lib/infinitum-commercial.mjs';
const company='org';
test('legacy sale shows recovered source amounts and payment without duplicating final value',()=>{
 const sale={valor_inicial_origem:1890,valor_final_origem:1663.2,valor_historico_informado:1663.2,forma_pagamento_informada:'CARTÃO'};
 assert.equal(saleDisplay(sale).initial,1890);assert.equal(saleDisplay(sale).final,1663.2);assert.equal(saleDisplay(sale).method,'CARTÃO');
 const x=summarizeCommercial([{id:'c',vendas:[sale,{valor_bruto_informado:100,valor_liquido_informado:80}]}]);
 assert.equal(x.finalRecorded,1743.2);assert.equal(x.initialRecorded,1990);assert.equal(x.historical,1663.2);
});
test('documented alias joins historic records; source record belongs to exact approved client',()=>{
 const clients=[{id:'a',empresa_id:company,cliente:'João Pedro da Silva'},{id:'b',empresa_id:company,cliente:'João Pedro'}];
 const directory=buildUnifiedDirectory({company,clients,sales:[{empresa_id:company,cliente_operacao_id:'a',produto:'LAUDO'},{empresa_id:company,cliente_operacao_id:'b',produto:'REVISIONAL'}],identityLinks:[{empresa_id:company,principal_id:'a',alias_id:'b',evidencia:'Controle administrativo e protocolo de seguro correspondente'}],supplements:[{id:'x',empresa_id:company,cliente_operacao_id:'a',cliente:'João Pedro da Silva',tipo:'seguro',valor:1035.17,status:'Recebido'}]});
 assert.equal(directory.length,1);assert.equal(directory[0].vendas_count,2);assert.equal(directory[0].complementos.length,1);assert.equal(directory[0].complementos[0].valor,1035.17);
});
test('no merging when an explicit alias crosses company or has conflicting CPFs',()=>{
 const clients=[{id:'a',empresa_id:company,cliente:'João Pedro da Silva'},{id:'b',empresa_id:company,cliente:'João Pedro'}];
 const processes=[{id:1,empresa_id:company,cliente:'João Pedro da Silva',cpf:'11122233344',cliente_operacao_id:'a',vinculo:'cnj_exato'},{id:2,empresa_id:company,cliente:'João Pedro',cpf:'99988877766',cliente_operacao_id:'b',vinculo:'cnj_exato'}];
 const r=buildUnifiedDirectory({company,clients,processes,identityLinks:[{empresa_id:company,principal_id:'a',alias_id:'b',evidencia:'Controle'},{empresa_id:'other',principal_id:'a',alias_id:'b',evidencia:'Controle'}]});
 assert.equal(r.length,2);
});
