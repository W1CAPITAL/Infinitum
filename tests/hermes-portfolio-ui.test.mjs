import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const component=readFileSync(new URL('../components/lexis-shared-office.jsx',import.meta.url),'utf8');
const history=readFileSync(new URL('../lib/portfolio-history.mjs',import.meta.url),'utf8');

test('a carteira consulta as leituras Hermes por empresa e processo sem nova consulta judicial',()=>{
 assert.match(component,/fetchCompanyRows\(db,'hermes_portfolio_scans'/);
 assert.match(component,/orderBy:'processo_id'/);
 assert.match(component,/hermesByProcess\[String\(p\.id\)\]/);
 assert.match(component,/Andamentos/);
 assert.match(component,/Última leitura do Hermes/);
 assert.match(component,/hermesScan\.datajud_ok/);
 assert.match(component,/hermesScan\.djen_ok/);
 assert.match(component,/hermesItems\.length/);
 assert.doesNotMatch(component,/openHermesHistory[\s\S]{0,400}consultHistoricalCase/);
});

test('o histórico Hermes é filtrado pela empresa e pelo ID do processo',()=>{
 assert.match(history,/from\('hermes_portfolio_scans'\)/);
 assert.match(history,/\.eq\('empresa_id',companyId\)\.eq\('processo_id',processId\)/);
 assert.match(history,/source_errors,events,findings/);
 assert.match(history,/savedHermesHistory\(scanResult\)/);
});
