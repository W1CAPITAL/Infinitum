import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
import {withAuthDeadline,observeWorkspaceAuth} from '../lib/auth-deadline.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('sessão não trava a interface indefinidamente',async()=>{
 await assert.rejects(withAuthDeadline(new Promise(()=>{}),25),e=>e?.code==='AUTH_TIMEOUT');
 assert.equal(await withAuthDeadline(Promise.resolve('ok'),25),'ok');
});
test('auth uses a shared observer and exposes retry when the session cannot be read',()=>{
 const provider=read('components/workspace-session-provider.jsx');
 assert.match(provider,/observeWorkspaceAuth\(db\.auth/);
 assert.match(read('components/secured-workspace.jsx'),/Tentar novamente/);
});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('a sign-out during the initial read wins over a stale session and cleanup prevents late events',async()=>{
 let emit,resolveRead,unsubscribed=0;
 const seen=[],order=[];
 const auth={
  onAuthStateChange(fn){order.push('subscribe');emit=fn;return{data:{subscription:{unsubscribe(){unsubscribed++}}}}},
  getSession(){order.push('read');return new Promise(resolve=>{resolveRead=resolve})}
 };
 const stop=observeWorkspaceAuth(auth,{onState:state=>seen.push(state)});
 assert.deepEqual(order,['subscribe','read']);
 emit('SIGNED_OUT',null);
 resolveRead({data:{session:{user:{id:'stale'}}}});
 await settle();
 assert.deepEqual(seen,[{session:null,loading:false,authFault:''}]);
 stop();emit('SIGNED_IN',{user:{id:'late'}});
 assert.equal(unsubscribed,1);assert.equal(seen.length,1);
});
test('a synchronous auth event prevents an obsolete initial read',()=>{
 const session={user:{id:'latest'}};let reads=0;const seen=[];
 const stop=observeWorkspaceAuth({
  onAuthStateChange(fn){fn('INITIAL_SESSION',session);return{data:{subscription:{unsubscribe(){}}}}},
  getSession(){reads++;return Promise.resolve({data:{session:null}})}
 },{onState:state=>seen.push(state)});
 assert.equal(reads,0);assert.equal(seen[0].session,session);stop();
});
test('initial auth read errors remain explicit and a later successful event clears them',async()=>{
 let emit;const seen=[];
 const stop=observeWorkspaceAuth({
  onAuthStateChange(fn){emit=fn;return{data:{subscription:{unsubscribe(){}}}}},
  getSession(){return Promise.resolve({error:new Error('indisponível')})}
 },{onState:state=>seen.push(state)});
 await settle();
 assert.equal(seen[0].authFault,'indisponível');assert.equal(seen[0].session,null);
 const session={user:{id:'valid'}};
 emit('SIGNED_IN',session);
 assert.deepEqual(seen[1],{session,loading:false,authFault:''});stop();
});
test('initial read still provides the session when no event is emitted',async()=>{
 const session={user:{id:'valid'}};const seen=[];
 const stop=observeWorkspaceAuth({
  onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}},
  getSession(){return Promise.resolve({data:{session}})}
 },{onState:state=>seen.push(state)});
 await settle();assert.deepEqual(seen,[{session,loading:false,authFault:''}]);stop();
});
test('verificação de membro tem prazo e relata falha separada de acesso negado',()=>{
 const s=read('lib/use-crm-access.js');assert.match(s,/withAuthDeadline/);assert.match(s,/error:/);
});
