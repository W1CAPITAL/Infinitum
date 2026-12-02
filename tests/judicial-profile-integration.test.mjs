
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScannerReview} from '../lib/blackhole-office-scanner.mjs';
import {buildScheduledReview} from '../supabase/functions/blackhole-hermes-scan/core.mjs';
import {lexisLegalFindings} from '../lib/lexis-hermes-engine.mjs';
const n='0000001-00.2026.8.26.0000',key=n.replace(/\D/g,'');
const snapshots=[{process_number:n,source:'djen',checked_at:'2026-08-11T12:00:00Z',payload:{items:[{source:'DJEN',date:'2026-08-10',title:'Decisão',description:'Defiro a justiça gratuita.'}]}}];
test('scanner manual and scheduled persist the same legal profile for each CNJ',()=>{
 const a=buildScannerReview(snapshots,{today:'2026-08-11'}).judicialProfiles[key];
 const b=buildScheduledReview(snapshots,'2026-08-11').judicialProfiles[key];
 assert.deepEqual(a,b);assert.equal(a.legalAid.value,'deferida');
});
test('Hermes engine shares legal aid classification',()=>{
 const f=lexisLegalFindings([{source:'DJEN',date:'2026-08-10',text:'Revogo a justiça gratuita.'}]);
 assert.equal(f.legalAid.value,'revogada');assert.equal(f.judicialProfile.legalAid.value,'revogada');
});
