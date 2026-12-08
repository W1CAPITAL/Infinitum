import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Registrar atendimento presents the emoji conflict scale and exact 0–100 slider in the same form',()=>{
 const office=read('components/lexis-shared-office.jsx');
 const picker=read('components/infinitum-conflict-score-picker.jsx');
 const levels=read('lib/infinitum-conflict-rating.mjs');
 assert.match(office,/conflictScore/);
 assert.match(office,/conflictNote/);
 assert.match(office,/selectedMode==='atendimento'[\s\S]*InfinitumConflictScorePicker/);
 assert.match(picker,/min="0"/);
 assert.match(picker,/max="100"/);
 assert.match(levels,/🟢/);
 assert.match(levels,/🟡/);
 assert.match(levels,/🟠/);
 assert.match(levels,/🔴/);
 assert.match(levels,/🚨/);
 assert.match(picker,/title=\{/);
 assert.match(picker,/Nível de conflituosidade/);
});

test('attendance save sends the optional score and objective note with the existing idempotency key',()=>{
 const office=read('components/lexis-shared-office.jsx');
 assert.match(office,/p_conflict_score:conflictScore/);
 assert.match(office,/p_conflict_note:conflictScore==null\?null:conflictNote\.trim\(\)/);
 assert.match(office,/p_idempotency_key:attendanceRequest\.current/);
});

test('the attendance database function includes the rating in its idempotency snapshot and records it transactionally',()=>{
 const sql=read('supabase/lexis-primary/20261208_infinitum_attendance_conflict_rating.sql');
 assert.match(sql,/p_conflict_score integer/);
 assert.match(sql,/p_conflict_note text/);
 assert.match(sql,/conflict_score[\s\S]*conflict_note/);
 assert.match(sql,/v_request[\s\S]*conflict_score[\s\S]*conflict_note/);
 assert.match(sql,/infinitum_registrar_nivel_conflito/);
 assert.match(sql,/'p:'\s*\|\|\s*p_processo_id::text/);
 assert.match(sql,/if v_evento is null[\s\S]*'idempotent',true/);
});

test('client ficha loads assessments attached to any process in the same ficha',()=>{
 const statement=read('lib/infinitum-client-statement.mjs');
 assert.match(statement,/clientRefs/);
 assert.match(statement,/'p:'\+String\(p\.id\)/);
 assert.match(statement,/\.in\('client_ref',refs\)/);
});
