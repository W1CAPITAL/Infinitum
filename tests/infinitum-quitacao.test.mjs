import test from 'node:test';
import assert from 'node:assert/strict';
import {buildUnifiedDirectory,loadUnifiedDirectory} from '../lib/infinitum-client-directory.mjs';
import {quitacaoStatus} from '../lib/infinitum-quitacao.mjs';
import {readFileSync} from 'node:fs';

const org='empresa-a';

test('payment status is only reported as paid when the source explicitly says Quitado',()=>{
 const paid=quitacaoStatus({record_type:'sales_quit',status_pagamento:'quitado_informado',status_detalhe:'Quitado 11/06/2025'});
 assert.equal(paid.label,'Quitado informado na planilha');
 assert.equal(paid.reportedPaid,true);
 assert.equal(paid.verified,false);
 const inProgress=quitacaoStatus({record_type:'kawan_tracking',status_operacional:'EM ANDAMENTO',homologacao:'sim'});
 assert.equal(inProgress.label,'Em andamento');
 assert.equal(inProgress.reportedPaid,false);
 const critical=quitacaoStatus({record_type:'kawan_tracking',status_operacional:'CRITICO'});
 assert.equal(critical.label,'Crítico');
 assert.equal(critical.reportedPaid,false);
 const seized=quitacaoStatus({record_type:'irreversivel',status_operacional:'Apreendido'});
 assert.equal(seized.label,'Apreendido — não comprova quitação');
 assert.equal(seized.reportedPaid,false);
 const operationalQuitado=quitacaoStatus({status_operacional:'Quitado'});
 assert.equal(operationalQuitado.label,'Quitado informado na planilha');
 assert.equal(operationalQuitado.verified,false);
});

test('quitacao records attach by exact client id and by a unique exact document only',()=>{
 const directory=buildUnifiedDirectory({
  company:org,
  clients:[{id:'c1',empresa_id:org,cliente:'Maria Santos'}],
  processes:[
   {id:1,empresa_id:org,cliente:'Maria Santos',cpf:'11122233344'},
   {id:2,empresa_id:org,cliente:'Maria Santos',cpf:'99988877766'}
  ],
  quitacaoRecords:[
   {id:'q1',empresa_id:org,cliente_operacao_id:'c1',cliente:'Maria Santos',record_type:'kawan_tracking'},
   {id:'q2',empresa_id:org,cliente_operacao_id:null,cliente:'Maria Santos',cpf:'999.888.777-66',record_type:'legacy_tracking'},
   {id:'q3',empresa_id:org,cliente_operacao_id:null,cliente:'Maria Santos',cpf:'333.222.111-00',record_type:'sales_quit'}
  ]
 });
 const historical=directory.find(x=>x.id==='h:c1');
 assert.equal(historical.quitacao.length,1);
 const ambiguousCpf=directory.find(x=>x.quitacao.some(q=>q.id==='q2'));
 assert.ok(ambiguousCpf);
 assert.equal(ambiguousCpf.quitacao[0].vinculo,'cpf_exato');
 const unmatched=directory.find(x=>x.quitacao.some(q=>q.id==='q3'));
 assert.ok(unmatched);
 assert.equal(unmatched.quitacao[0].vinculo,'sem_vinculo');
});

test('directory reads the base processos table rather than the failing aggregate view',async()=>{
 const calls=[];
 const rows={
  clientes_operacao:[{id:'c1',empresa_id:org,cliente:'Ana Maria Silva'}],
  infinitum_vendas_enriquecidas_v3:[],
  processos:[{id:10,empresa_id:org,cliente:'Ana Maria Silva',cpf:'11122233344',dados:{}}],
  crm_negocios:[],crm_receber:[],infinitum_ocorrencias_financeiras_v1:[],
  infinitum_status_financeiro_v2:[],infinitum_vinculos_identidade_v1:[],
  infinitum_complementos_cliente_v1:[],infinitum_decisoes_identidade_v1:[],
  infinitum_quitacao_registros_v1:[{id:'q1',empresa_id:org,cliente_operacao_id:'c1',cliente:'Ana Maria Silva',record_type:'kawan_tracking'}]
 };
 const db={from(table){
  calls.push(table);const filters={};
  const q={select(columns){
   if(table==='processos'){
    // Match the production base table schema, not the historical association view.
    assert.ok(!columns.split(',').includes('cliente_operacao_id'),'processos has no cliente_operacao_id column');
    assert.ok(columns.split(',').includes('dados'),'preserve legacy process data');
   }
   return q;
  },eq(k,v){filters[k]=v;return q},order(){return q},range(){
   assert.equal(filters.empresa_id,org);
   return Promise.resolve({data:rows[table]||[],error:null})
  }};
  return q;
 }};
 const result=await loadUnifiedDirectory(db,org);
 assert.ok(calls.includes('processos'));
 assert.ok(!calls.includes('infinitum_cliente_processos_v2'));
 const client=result.directory.find(x=>x.id==='h:c1');
 assert.equal(client.processos.length,1);
 assert.equal(client.processos[0].vinculo,'nome_exato');
 assert.equal(client.quitacao.length,1);
});

test('client ficha and PDF expose the imported quitação history and its source',()=>{
 const ui=readFileSync(new URL('../components/infinitum-client-profile.jsx',import.meta.url),'utf8');
 const pdf=readFileSync(new URL('../lib/executive-pdf.mjs',import.meta.url),'utf8');
 assert.match(ui,/Quitação e acompanhamento/);
 assert.match(ui,/client\.quitacao/);
 assert.match(ui,/status_pagamento/);
 assert.match(pdf,/Quitação e acompanhamento/);
 assert.match(pdf,/source_sheet/);
 assert.match(pdf,/source_file/);
 assert.match(pdf,/status_pagamento/);
});
