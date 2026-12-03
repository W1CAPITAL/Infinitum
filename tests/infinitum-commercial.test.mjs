import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeCommercial, safeCells, salePatch} from '../lib/infinitum-commercial.mjs';
import {buildCommercialPdf} from '../lib/executive-pdf.mjs';
test('source-cell rendering tolerates stale rows during a mode switch',()=>{
 assert.deepEqual(safeCells({id:'client',cliente:'Pessoa'}),[]);
 assert.deepEqual(safeCells({celulas:null}),[]);
 assert.deepEqual(safeCells({celulas:['x',0,false]}),['x',0,false]);
});
test('dashboard preserves repeated sales and never treats historical values as paid',()=>{
 const rows=[{id:'h:a',vendas:[{produto:'LAUDO',data_origem:'2026-01-01',valor_bruto_informado:100,valor_liquido_informado:80},{produto:'laudo',data_origem:'2026-01-01',valor_bruto_informado:100,valor_liquido_informado:80},{produto:null,data_origem:'2024-01-01',valor_historico_informado:50}],negocios:[],receber:[]}];
 const result=summarizeCommercial(rows);
 assert.equal(result.count,3);assert.equal(result.gross,200);assert.equal(result.net,160);assert.equal(result.historical,50);assert.equal(result.products.find(x=>x.label==='LAUDO').count,2);
 assert.equal(summarizeCommercial(rows,{year:'2026'}).count,2);
 assert.equal(summarizeCommercial(rows,{year:'2024'}).gross,null);
});
test('sale edits preserve numeric types and reject invalid values',()=>{
 assert.deepEqual(salePatch({produto:' LAUDO ',bruto:'150.25',liquido:''}),{produto:'LAUDO',bruto:150.25,liquido:null});
 assert.throws(()=>salePatch({bruto:'banana'}));
 assert.throws(()=>salePatch({linha:2}));
});
test('commercial report is a PDF, with product and historical values kept separate',()=>{
 const model=summarizeCommercial([{id:'h:a',vendas:[{produto:'LAUDO',valor_bruto_informado:100}],negocios:[],receber:[]}]);
 const pdf=new TextDecoder().decode(buildCommercialPdf(model,{period:'Todos os anos'}));
 assert.ok(pdf.startsWith('%PDF-1.4'));assert.ok(pdf.includes('%%EOF'));
 assert.ok(pdf.includes('4C4155444F'));
});

import {portfolioUpdate,mapLexisProcess} from '../lib/lexis-shared-portfolio.mjs';
test('process product is editable independently of official court data',()=>{assert.equal(mapLexisProcess({id:1,produtos:'LAUDO'}).produtos,'LAUDO');assert.deepEqual(portfolioUpdate({produtos:' CERTIDÃO ',status:'decisão oficial'}),{produtos:'CERTIDÃO'});});
