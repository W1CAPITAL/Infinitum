export function draftForChat(drafts,jid){return jid?String(drafts?.[jid]||''):''}
export function updateChatDraft(drafts,jid,value){if(!jid)return drafts;const next={...drafts};if(value)next[jid]=String(value).slice(0,3000);else delete next[jid];return next}
export function acceptedSendState(accepted,refreshError){return accepted?{accepted:true,retry:false,notice:refreshError?'Envio aceito pelo serviço; atualização indisponível. Não reenvie sem conferir o histórico.':'Envio aceito pelo serviço. Entrega e leitura dependem da confirmação do WhatsApp.'}:{accepted:false,retry:false,notice:'Envio não confirmado. Confira o histórico antes de tentar novamente.'}}
export function serviceState(result,type){
 if(result?.status==='pending')return {label:'Verificando…',tone:'pending'};
 if(result?.status!=='fulfilled'||!result.value?.ok)return {label:'Consulta indisponível',tone:'unknown'};
 const value=result.value;
 if(type==='wa')return value.connected===true&&value.configured===true?{label:'Conectado',tone:'ready'}:value.configured===true?{label:'Desconectado',tone:'warning'}:{label:'Não configurado',tone:'warning'};
 if(type==='ai')return value.configured===true?{label:'Configurado · geração não testada',tone:'ready'}:{label:'IA remota não configurada',tone:'warning'};
 return {label:'Fonte consultada',tone:'ready'};
}
export function mergeHistory(rows=[],incoming=[]){const byId=new Map();for(const row of [...rows,...incoming])if(row?.id)byId.set(row.id,row);return [...byId.values()].sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)))}
export function allowsExternalFallback(consent,fallback){return consent===true&&fallback===true}

export function parsePreferredMotor(value){
 if(value==null)return 'auto';
 if(typeof value!=='string'||!['auto','colibri','minicpm','minimax','claude','groq','xai','openrouter','gemini','predictlm'].includes(value))
  throw new Error('Motor solicitado inválido. Selecione um motor disponível.');
 return value;
}

// Explicit selection is independent of permission to try other providers.
// Auto may choose the first configured engine; only opt-in enables a cascade.
export function planRemoteEngines({preferred='auto',motors=[],predictlm=false,defaultProvider=false,consent=false,fallback=false}={}){
 if(!consent)return {mode:'none',motors:[],predictlm:false,allowFallback:false};
 const allowFallback=fallback===true;
 if(preferred==='predictlm')return {mode:predictlm?'predictlm':'missing',motors:[],predictlm:!!predictlm,allowFallback:false};
 if(preferred!=='auto'){
  const match=motors.find(m=>m.id===preferred);
  return {mode:match?'cascade':'missing',motors:match?[match]:[],predictlm:false,allowFallback:false};
 }
 if(motors.length)return {mode:'cascade',motors:allowFallback?motors:motors.slice(0,1),predictlm:allowFallback&&!!predictlm,allowFallback};
 if(predictlm)return {mode:'predictlm',motors:[],predictlm:true,allowFallback:false};
 return {mode:defaultProvider?'default':'none',motors:[],predictlm:false,allowFallback:false};
}
