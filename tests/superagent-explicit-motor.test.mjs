import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const text=readFileSync(new URL('../app/api/superagente/route.js',import.meta.url),'utf8');
test('explicit Colibri selection never silently forwards sensitive prompts to another model',()=>{
 assert.match(text,/preferredMotor=parsePreferredMotor\(body\?\.preferredMotor\)/);
 assert.match(text,/planRemoteEngines\(\{preferred:preferredMotor/);
 assert.match(text,/allowFallback:plan\.allowFallback/);
 assert.match(text,/if\(!plan\.predictlm\)throw e/);
});

test('invalid explicit motor cannot silently become auto',async()=>{
 const {parsePreferredMotor}=await import('../lib/infinitum-agent-policy.mjs');
 assert.equal(parsePreferredMotor(undefined),'auto');
 assert.equal(parsePreferredMotor('colibri'),'colibri');
 assert.throws(()=>parsePreferredMotor('colibri-typo'),/motor/i);
 assert.throws(()=>parsePreferredMotor({id:'colibri'}),/motor/i);
});
test('explicit Colibri only uses the selected configured motor, even with cascade consent',async()=>{
 const {planRemoteEngines}=await import('../lib/infinitum-agent-policy.mjs');
 const motors=[{id:'colibri'},{id:'claude'}];
 const plan=planRemoteEngines({preferred:'colibri',motors,predictlm:true,defaultProvider:true,consent:true,fallback:true});
 assert.deepEqual(plan.motors,[motors[0]]);assert.equal(plan.allowFallback,false);assert.equal(plan.predictlm,false);
 assert.equal(planRemoteEngines({preferred:'colibri',motors:[motors[1]],predictlm:true,defaultProvider:true,consent:true,fallback:true}).mode,'missing');
 assert.equal(planRemoteEngines({preferred:'colibri',motors,consent:false}).mode,'none');
});
