import test from 'node:test';
import assert from 'node:assert/strict';
import {conflictLevel,validateConflictScore} from '../lib/infinitum-conflict-rating.mjs';
import {readFileSync} from 'node:fs';

test('conflict score bands are stable at every boundary from 0 to 100',()=>{
 const cases=[[0,'Baixo','🟢'],[20,'Baixo','🟢'],[21,'Atenção','🟡'],[40,'Atenção','🟡'],[41,'Moderado','🟠'],[60,'Moderado','🟠'],[61,'Alto','🔴'],[80,'Alto','🔴'],[81,'Crítico','🚨'],[100,'Crítico','🚨']];
 for(const [score,label,emoji] of cases){const level=conflictLevel(score);assert.equal(level.label,label);assert.equal(level.emoji,emoji);assert.ok(level.tooltip.length>10)}
 assert.equal(conflictLevel(null),null);assert.equal(conflictLevel(101),null);
});
test('only integer conflict scores between zero and one hundred are accepted',()=>{
 for(const score of [0,1,50,99,100])assert.equal(validateConflictScore(score),score);
 for(const score of [-1,101,1.5,'abc'])assert.throws(()=>validateConflictScore(score));
 assert.equal(validateConflictScore(null),null);
});
test('client ficha exposes emoji selection, mouse guidance, audit history and the slider',()=>{
 const ui=readFileSync(new URL('../components/infinitum-conflict-rating.jsx',import.meta.url),'utf8');
 const picker=readFileSync(new URL('../components/infinitum-conflict-score-picker.jsx',import.meta.url),'utf8');
 assert.match(picker,/type="range"/);assert.match(picker,/min="0"/);assert.match(picker,/max="100"/);assert.match(picker,/title=\{/);
 assert.match(ui,/infinitum_registrar_nivel_conflito/);assert.match(picker,/Justificativa objetiva/);assert.match(ui,/assessed_by_name/);
});
test('the client statement PDF contains the current score, category, reason and assessor',()=>{
 const pdf=readFileSync(new URL('../lib/executive-pdf.mjs',import.meta.url),'utf8');
 assert.match(pdf,/Nível de conflituosidade no atendimento/);assert.match(pdf,/conflictHistory/);assert.match(pdf,/assessed_by_name/);assert.match(pdf,/note/);
});
test('conflict assessment migration enforces company isolation and append-only writes',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261208160000_infinitum_avaliacoes_conflito.sql',import.meta.url),'utf8');
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/empresa_id = public\.get_user_empresa_id\(\)/);
 assert.match(sql,/security definer/i);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/grant select on public\.infinitum_avaliacoes_conflito to authenticated/i);
 assert.match(sql,/revoke all on public\.infinitum_avaliacoes_conflito from anon, authenticated/i);
});
