import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeHermesPortfolio,hermesReadingStatus} from '../lib/hermes-portfolio-readings.mjs';

const rows=[
 {processo_id:1,state:'ready',datajud_ok:true,djen_ok:true,attempted_at:'2026-12-08T10:00:00Z',checked_at:'2026-12-08T10:01:00Z'},
 {processo_id:2,state:'partial',datajud_ok:true,djen_ok:false,attempted_at:'2026-12-08T09:00:00Z',checked_at:'2026-12-08T09:01:00Z'},
 {processo_id:3,state:'partial',datajud_ok:false,djen_ok:true,attempted_at:'2026-12-08T08:00:00Z',checked_at:'2026-12-08T08:01:00Z'},
 {processo_id:4,state:'unavailable',datajud_ok:false,djen_ok:false,attempted_at:'2026-12-08T07:00:00Z',checked_at:'2026-12-08T07:01:00Z'},
 {processo_id:5,state:'scanning',datajud_ok:false,djen_ok:false,attempted_at:'2026-12-08T10:02:00Z',checked_at:null}
];

test('resume a carteira Hermes sem misturar leitura parcial, indisponível e em andamento',()=>{
 const summary=summarizeHermesPortfolio(new Map(rows.map(row=>[String(row.processo_id),row])),8);
 assert.deepEqual({
  totalProcesses:summary.totalProcesses,
  scanned:summary.scanned,
  ready:summary.ready,
  partial:summary.partial,
  unavailable:summary.unavailable,
  scanning:summary.scanning,
  withoutReading:summary.withoutReading,
  datajudConfirmed:summary.datajudConfirmed,
  djenConfirmed:summary.djenConfirmed,
  latestCheckedAt:summary.latestCheckedAt,
  latestAttemptedAt:summary.latestAttemptedAt
 },{
  totalProcesses:8,scanned:5,ready:1,partial:2,unavailable:1,scanning:1,withoutReading:3,
  datajudConfirmed:2,djenConfirmed:2,
  latestCheckedAt:'2026-12-08T10:01:00Z',
  latestAttemptedAt:'2026-12-08T10:02:00Z'
 });
});

test('o estado de leitura distingue análise em andamento de fonte indisponível',()=>{
 assert.equal(hermesReadingStatus(rows[4]).label,'Verificação em andamento');
 assert.equal(hermesReadingStatus(rows[3]).label,'Fontes indisponíveis');
});
