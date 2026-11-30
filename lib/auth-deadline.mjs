// Evita interfaces presas permanentemente quando o SDK de auth mantém um Web Lock.
// O timeout termina apenas a espera de UI; não cancela ou autoriza autenticação.
export function withAuthDeadline(promise,ms=9000){
 if(!Number.isFinite(ms)||ms<1)throw new TypeError('Prazo de autenticação inválido.');
 let timeout;
 return Promise.race([
  Promise.resolve(promise),
  new Promise((_,reject)=>{timeout=setTimeout(()=>{
    const error=new Error('A autenticação não respondeu. Tente novamente ou reinicie a sessão local.');
    error.code='AUTH_TIMEOUT';reject(error);
  },ms)})
 ]).finally(()=>clearTimeout(timeout));
}

// Subscribe before the initial read to avoid missing sign-in/out events.
// An initial read that finishes after ANY auth event must not overwrite it.
export function observeWorkspaceAuth(auth,{onState,onPasswordRecovery=()=>{},timeoutMs=9000}={}){
 let active=true,version=0,subscription=null;
 const initialVersion=version;
 const cleanup=()=>{active=false;subscription?.unsubscribe()};
 const publishFault=error=>onState({session:null,loading:false,authFault:error?.message||'A sessão não respondeu dentro do prazo.'});
 try{
  const {data}=auth.onAuthStateChange((event,session)=>{
   if(!active)return;
   version++;
   if(event==='PASSWORD_RECOVERY')onPasswordRecovery();
   onState({session:session||null,loading:false,authFault:''});
  });
  subscription=data?.subscription;
 }catch(error){publishFault(error);return cleanup}
 if(version===initialVersion){
  (async()=>{
   try{
    const {data,error}=await withAuthDeadline(auth.getSession(),timeoutMs);
    if(!active||version!==initialVersion)return;
    if(error)throw error;
    onState({session:data?.session||null,loading:false,authFault:''});
   }catch(error){if(active&&version===initialVersion)publishFault(error)}
  })();
 }
 return cleanup;
}
