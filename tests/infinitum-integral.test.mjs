import test from 'node:test';
import assert from 'node:assert/strict';
import {validCnj,requestCnjCorrection} from '../lib/infinitum-integral.mjs';
test('CNJ checksum, formatting and confirmation',async()=>{
 const n='0000001',tail='20268260100',dv=String(98n-BigInt(n+tail+'00')%97n).padStart(2,'0');
 const raw=n+dv+tail;const cnj=validCnj(raw);assert.ok(cnj);assert.equal(validCnj(n+'00'+tail),null);assert.equal(validCnj('x'+raw),null);
 const db={rpc:async(name,p)=>{assert.equal(name,'infinitum_corrigir_cnj');assert.equal(p.p_processo_id,42);assert.equal(p.p_cnj_novo,cnj);return {data:{ok:true,situacao:'pendente_revisao',cnj}}}};
 assert.equal((await requestCnjCorrection(db,{id:42,process_number:''},raw,'Corrigir cadastro')).situacao,'pendente_revisao');
});
