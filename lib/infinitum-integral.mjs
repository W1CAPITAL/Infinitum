export function validCnj(value){
 const s=String(value??'').trim();
 if(!/^[\d.\-\s]+$/.test(s))return null;
 const n=s.replace(/\D/g,'');if(n.length!==20)return null;
 if(BigInt(n.slice(0,7)+n.slice(9)+n.slice(7,9))%97n!==1n)return null;
 return n.slice(0,7)+'-'+n.slice(7,9)+'.'+n.slice(9,13)+'.'+n.slice(13,14)+'.'+n.slice(14,16)+'.'+n.slice(16);
}
export async function requestCnjCorrection(db,editing,newNumber,reason){
 const cnj=validCnj(newNumber),motivo=String(reason??'').trim();
 if(!cnj)throw Error('CNJ inválido. Confira os 20 dígitos e o dígito verificador.');
 if(motivo.length<5||motivo.length>1000)throw Error('Informe o motivo da correção.');
 const {data,error}=await db.rpc('infinitum_corrigir_cnj',{p_processo_id:editing.id,p_cnj_anterior:editing.process_number||'',p_cnj_novo:cnj,p_motivo:motivo});
 if(error||data?.ok!==true||!['aplicado','pendente_revisao','sem_alteracao'].includes(data.situacao))throw Error(error?.message||'Banco não confirmou a correção.');
 return data;
}
