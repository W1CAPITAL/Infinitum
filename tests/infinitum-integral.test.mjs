import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validCnj,requestCnjCorrection} from '../lib/infinitum-integral.mjs';
test('CNJ checksum, formatting and confirmation',async()=>{
 const n='0000001',tail='20268260100',dv=String(98n-BigInt(n+tail+'00')%97n).padStart(2,'0');
 const raw=n+dv+tail;const cnj=validCnj(raw);assert.ok(cnj);assert.equal(validCnj(n+'00'+tail),null);assert.equal(validCnj('x'+raw),null);
 const db={rpc:async(name,p)=>{assert.equal(name,'infinitum_corrigir_cnj');assert.equal(p.p_processo_id,42);assert.equal(p.p_cnj_novo,cnj);return {data:{ok:true,situacao:'pendente_revisao',cnj}}}};
 assert.equal((await requestCnjCorrection(db,{id:42,process_number:''},raw,'Corrigir cadastro')).situacao,'pendente_revisao');
});

import {prepareWorkbook,validateSnapshot,excelColumn,areaForSheet} from '../lib/infinitum-integral.mjs';
test('all sheets and original line positions are preserved, including empty sheets and zeroes',()=>{
 const x=prepareWorkbook([{sheet:'Financeiro',data:[['Cliente','Valor'],[null,null],['Teste',0]]},{sheet:'Seguros',data:[]}],'test.xlsx','a'.repeat(64));
 assert.equal(x.total_linhas,2);assert.equal(x.linhas[1].linha,3);assert.equal(x.linhas[1].celulas[1],0);assert.equal(x.manifesto.Seguros.linhas,0);assert.equal(x.manifesto.Financeiro.cabecalho,1);
 assert.throws(()=>validateSnapshot({...x,total_linhas:10}));assert.equal(excelColumn(26),'AA');
 assert.equal(areaForSheet('Seguros Canc.'),'Seguros');assert.equal(areaForSheet('VENDAS 2026'),'Comercial');assert.equal(areaForSheet('LEADS QUITAÇÃO '),'Oportunidades');
});

test('one page integrates authenticated source corrections and all-area navigation',()=>{
 const ui=readFileSync(new URL('../components/infinitum-integral.jsx',import.meta.url),'utf8');
 assert.match(ui,/infinitum_planilha_registros/);assert.match(ui,/infinitum_editar_linha_importada/);assert.match(ui,/Todas as abas da área/);
 assert.match(ui,/infinitum_vendas_importadas_v1/);
});
