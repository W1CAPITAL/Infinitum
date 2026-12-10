import test from 'node:test';
import assert from 'node:assert/strict';
import {filterQuitacaoRecords,buildQuitacaoCsv} from '../lib/infinitum-quitacao-workspace.mjs';
import {readFileSync} from 'node:fs';

const records=[
 {id:'q1',cliente:'Ana Maria',cpf:'11122233344',record_type:'kawan_tracking',status_operacional:'EM ANDAMENTO',financeira:'Safra',data_venda:'2025-02-10',valor_venda:1000,source_file:'KAWAN.xlsx',source_sheet:'Acompanhamento',source_row:2},
 {id:'q2',cliente:'Bruno Silva',record_type:'sales_quit',status_pagamento:'quitado_informado',status_operacional:'Quitado',data_venda:'2025-04-12',valor_venda:2500,source_file:'Vendas.xlsx',source_sheet:'Quitados',source_row:4},
 {id:'q3',cliente:'Carla Souza',record_type:'legacy_tracking',status_operacional:'CRITICO',data_venda:'2024-11-01',source_file:'Histórico.xlsx',source_sheet:'2024',source_row:7},
 {id:'q4',cliente:'Diego Lima',record_type:'irreversivel',status_operacional:'Apreendido',source_file:'Histórico.xlsx',source_sheet:'Irreversível',source_row:9}
];

test('quitacao workspace filters only its own records by status, source type and search',()=>{
 assert.deepEqual(filterQuitacaoRecords(records,{status:'reported'}).map(x=>x.id),['q2']);
 assert.deepEqual(filterQuitacaoRecords(records,{status:'in_progress'}).map(x=>x.id),['q1']);
 assert.deepEqual(filterQuitacaoRecords(records,{status:'critical'}).map(x=>x.id),['q3']);
 assert.deepEqual(filterQuitacaoRecords(records,{status:'seized'}).map(x=>x.id),['q4']);
 assert.deepEqual(filterQuitacaoRecords(records,{type:'legacy_tracking'}).map(x=>x.id),['q3']);
 assert.deepEqual(filterQuitacaoRecords(records,{search:'SAFRA'}).map(x=>x.id),['q1']);
 assert.deepEqual(filterQuitacaoRecords(records,{search:'111.222.333-44'}).map(x=>x.id),['q1']);
});

test('quitacao workspace sorts newest records first and keeps source rows distinct',()=>{
 const rows=filterQuitacaoRecords(records);
 assert.deepEqual(rows.map(x=>x.id),['q2','q1','q3','q4']);
 assert.equal(rows.length,4);
});

test('quitacao CSV exports only selected records with source traceability and safe escaping',()=>{
 const csv=buildQuitacaoCsv([{...records[0],cliente:'Ana; Maria',observacoes:'=HYPERLINK("https://example.com")'}]);
 assert.ok(csv.startsWith('\uFEFF'));
 assert.match(csv,/Ana; Maria/);
 assert.match(csv,/KAWAN\.xlsx/);
 assert.match(csv,/Acompanhamento/);
 assert.doesNotMatch(csv,/^=HYPERLINK/m);
});

test('dedicated Quitação page reads the imported table and does not mutate financial evidence',()=>{
 const ui=readFileSync(new URL('../components/infinitum-quitacao-workspace.jsx',import.meta.url),'utf8');
 const route=readFileSync(new URL('../app/quitacao/page.jsx',import.meta.url),'utf8');
 assert.match(ui,/infinitum_quitacao_registros_v1/);
 assert.match(ui,/fetchDirectoryRows/);
 assert.match(ui,/quitacaoStatus/);
 assert.match(ui,/buildQuitacaoCsv/);
 assert.match(ui,/source_file/);
 assert.match(ui,/source_sheet/);
 assert.match(ui,/Com Ficha 360°/);
 assert.match(ui,/encodeURIComponent\('h:'\+record\.cliente_operacao_id\)/);
 assert.doesNotMatch(ui,/\.insert\(|\.update\(|\.delete\(/);
 assert.match(route,/active="Quitação"/);
});
