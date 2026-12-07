import test from 'node:test';
import assert from 'node:assert/strict';
import {savedHermesHistory,loadHermesScan,hermesReadingStatus} from '../lib/hermes-portfolio-readings.mjs';
import {fetchCompanyRows} from '../lib/lexis-company-data.mjs';

const scan={
 state:'partial',
 attempted_at:'2026-12-06T11:50:00.000Z',
 checked_at:'2026-12-06T11:55:00.000Z',
 datajud_ok:true,
 djen_ok:false,
 last_datajud_movement_at:'2026-12-05T12:00:00.000Z',
 last_djen_publication_at:'2026-12-04',
 source_errors:{djen:'HTTP 429'},
 events:[
  {source:'DataJud',at:'2026-12-05',text:'Movimentação processual confirmada pelo Hermes.'},
  {source:'DJEN',at:'2026-12-04',text:'Publicação oficial preservada pelo Hermes.',url:'https://comunica.pje.jus.br/consulta?hash=abc'},
  {source:'DJEN',at:'2026-12-03',text:'Registro sem link confiável.',url:'javascript:alert(1)'},
  {source:'DataJud',at:'data-inválida',text:'Data inválida não deve aparecer.'},
  {source:'Outra fonte',at:'2026-12-06',text:'Fonte não oficial não deve aparecer.'}
 ]
};

test('converte eventos persistidos pelo Hermes em andamentos oficiais, sem validar cache como consulta nova',()=>{
 const items=savedHermesHistory(scan);
 assert.equal(items.length,3);
 assert.equal(items[0].source,'DataJud');
 assert.equal(items[0].date,'2026-12-05');
 assert.equal(items[0].title,'Movimentação processual (DataJud)');
 assert.equal(items[0].description,'Movimentação processual confirmada pelo Hermes.');
 assert.equal(items[1].source,'DJEN');
 assert.equal(items[1].link,'https://comunica.pje.jus.br/consulta?hash=abc');
 assert.equal(items[2].link,undefined);
 assert.equal(items[0].savedAt,undefined);
});

test('carrega a última leitura Hermes usando somente o processo e a empresa autorizados',async()=>{
 const calls=[];
 const db={from(table){
  const filters={};let single=false;
  const q={
   select(){return q},
   eq(key,value){filters[key]=value;return q},
   order(){return q},
   limit(){return q},
   maybeSingle(){single=true;return q},
   then(resolve,reject){
    calls.push({table,filters:{...filters},single});
    const data=table==='hermes_portfolio_scans'?scan:[];
    return Promise.resolve({data,error:null}).then(resolve,reject);
   }
  };
  return q;
 }};
 const result=await loadHermesScan(db,'company-a',17);
 const query=calls.find(x=>x.table==='hermes_portfolio_scans');
 assert.deepEqual(query.filters,{empresa_id:'company-a',processo_id:17});
 assert.equal(query.single,true);
 assert.equal(result.state,'partial');
 assert.equal(savedHermesHistory(result).length,3);
});

test('paginação da carteira aceita a chave composta processo_id sem perder o filtro de empresa',async()=>{
 const calls=[];
 const db={
  auth:{async getSession(){return {data:{session:{access_token:'test-token'}}}}},
  from(table){
   const filters={},orders=[];
   const q={
    select(){return q},
    eq(key,value){filters[key]=value;return q},
    order(key){orders.push(key);return q},
    range(from,to){calls.push({table,filters:{...filters},orders:[...orders],from,to});return Promise.resolve({data:[],error:null})}
   };
   return q;
  }
 };
 const rows=await fetchCompanyRows(db,'hermes_portfolio_scans','empresa_id,processo_id,state','company-a',{pageSize:100,maxRows:5000,orderBy:'processo_id'});
 assert.deepEqual(rows,[]);
 assert.equal(calls[0].table,'hermes_portfolio_scans');
 assert.deepEqual(calls[0].filters,{empresa_id:'company-a'});
 assert.deepEqual(calls[0].orders,['processo_id']);
});

test('a falha de ambas as fontes mantém os eventos anteriores visíveis',()=>{
 const unavailable={...scan,state:'unavailable',datajud_ok:false};
 assert.equal(hermesReadingStatus(unavailable).label,'Fontes indisponíveis');
 assert.equal(savedHermesHistory(unavailable).length,3);
 assert.equal(hermesReadingStatus(null).label,'Pendente de leitura');
 assert.equal(hermesReadingStatus({...scan,state:'checked',djen_ok:true}).label,'Leitura atualizada');
});
