// Identity decisions are reversible. Names suggest candidates; documentary or corroborating contacts
// authorize automatic reconciliation only when no conflict is present.
const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const array=v=>Array.isArray(v)?v:[];
const uniq=v=>[...new Set(v.filter(Boolean))];
const digits=v=>String(v??'').replace(/\D/g,'');
const prepositions=new Set(['de','da','do','dos','das','e']);
const suffixes=new Set(['junior','jr','filho','filha','neto','neta','sobrinho','sobrinha','segundo','ii','iii']);
const doc=v=>{const d=digits(v);return [11,14].includes(d.length)&&!/^(\d)\1+$/.test(d)?d:''};
function validCpf(d){if(d.length!==11)return false;const calc=len=>{let n=0;for(let i=0;i<len;i++)n+=Number(d[i])*(len+1-i);const r=n*10%11;return r===10?0:r};return calc(9)===Number(d[9])&&calc(10)===Number(d[10])}
const phone=v=>{let d=digits(v);if(d.startsWith('55')&&[12,13].includes(d.length))d=d.slice(2);return [10,11].includes(d.length)&&!/^(\d)\1+$/.test(d)&&Number(d.slice(0,2))>=11?d:''};
const email=v=>{const s=String(v??'').trim().toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)&&!/^(contato|financeiro|administrativo|juridico|atendimento|suporte)@/.test(s)?s:''};
function tokens(raw,canonicalName){const name=String(canonicalName(raw)??'');if(/[\/&+]/.test(name)||/\d/.test(name))return [];const a=normalize(name).split(' ').filter(t=>t&&!prepositions.has(t));return a.length>=2&&!['cliente','nome','sem','cadastro','total','indefinido','desconhecido'].includes(a[0])?a:[]}
function oneEdit(a,b){if(a===b)return true;if(Math.min(a.length,b.length)<4||Math.abs(a.length-b.length)>1)return false;let i=0,j=0,d=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++}return d+(a.length-i)+(b.length-j)<=1}
function subsequence(short,long){let i=0;for(const x of long){if(short[i]===x||(short[i]?.length===1&&x.startsWith(short[i])))i++;if(i===short.length)return true}return false}
function nameRelation(a,b){
 if(a.length<2||b.length<2)return null;
 const suffixA=suffixes.has(a.at(-1))?a.at(-1):'',suffixB=suffixes.has(b.at(-1))?b.at(-1):'';
 const familyConflict=suffixA!==suffixB;
 if(a.join(' ')===b.join(' '))return {basis:'Nome normalizado',familyConflict:false,exact:true};
 const [short,long]=a.length<=b.length?[a,b]:[b,a];
 if(a[0]===b[0]&&subsequence(short,long))return {basis:familyConflict?'Nome com sufixo familiar':'Nome abreviado',familyConflict,exact:false};
 if(a.length===b.length&&a.length>=3&&a.filter((x,i)=>x!==b[i]).length===1&&a.every((x,i)=>oneEdit(x,b[i])))return {basis:'Variação de grafia',familyConflict,exact:false};
 return null;
}
const pair=(a,b)=>[a,b].sort().join('|');
const overlap=(a,b)=>a.some(x=>b.includes(x));
const ref=(prefix,id)=>id==null||id===''?'':prefix+':'+String(id);
function sourceRefs(c){return uniq([...array(c.historical_ids).map(x=>ref('h',x)),ref('h',c.historical_id),...array(c.processos).map(x=>ref('p',x.id)),...array(c.complementos).map(x=>ref('s',x.id)),...array(c.negocios).map(x=>ref('n',x.id)),...array(c.receber).map(x=>ref('f',x.id)),...array(c.ocorrencias).map(x=>ref('o',x.id))])}
function profile(c,canonicalName){
 const ps=array(c.processos),ns=array(c.negocios),ss=array(c.complementos);
 const names=uniq([c.cliente,...array(c.aliasNames),...ps.map(p=>p.cliente)]).map(n=>tokens(n,canonicalName)).filter(a=>a.length>=2);
 const docs=uniq([...ps.map(p=>doc(p.cpf)),...ns.map(n=>doc(n.cliente_doc))]);
 const phones=uniq([...ps.map(p=>phone(p.telefone)),...ns.map(n=>phone(n.cliente_telefone)),...ss.map(s=>phone(s.telefone))]);
 const emails=uniq([...ps.map(p=>email(p.email)),...ns.map(n=>email(n.cliente_email))]);
 return {names,docs,phones,emails,refs:sourceRefs(c),divergent:ps.some(p=>p.vinculo==='divergente')};
}
function relation(a,b){let best=null;for(const x of a.names)for(const y of b.names){const r=nameRelation(x,y);if(r&&(!best||r.exact&&!best.exact||!r.familyConflict&&best.familyConflict))best=r}return best}
function conflict(a,b){return new Set([...a.docs,...b.docs]).size>1}
function indexAdd(index,key,id){if(!key)return;if(!index.has(key))index.set(key,new Set());index.get(key).add(id)}
function counts(c){return {processos:array(c.processos).length,vendas:array(c.vendas).length,complementos:array(c.complementos).length,negocios:array(c.negocios).length,ocorrencias:array(c.ocorrencias).length}}
function priority(c){return (c.historical_id?1000:0)+Math.min(50,tokens(c.cliente,x=>x).length)*10+(array(c.processos).length?5:0)}
export function reconcileClientIdentities(entries,{company,decisions=[],canonicalName=x=>x}={}){
 const records=new Map(),owners=new Map(),separated=new Set(),active=array(decisions).filter(d=>d?.empresa_id===company&&!d.revogado_em&&d.principal_ref&&d.alias_ref&&d.principal_ref!==d.alias_ref);
 for(const [id,c] of entries){const p=profile(c,canonicalName);records.set(id,p);for(const k of p.refs)owners.set(k,id);c.identityCandidates=[];c.identityDecisions=[];c.identityRefs=p.refs;c.identityRef=p.refs[0]||null}
 for(const d of active)if(d.decisao==='separar')separated.add(pair(d.principal_ref,d.alias_ref));
 const apart=(a,b)=>a.refs.some(x=>b.refs.some(y=>separated.has(pair(x,y))));
 function merge(anchorId,otherId,evidence,decision=null){
  if(anchorId===otherId)return true;const a=entries.get(anchorId),b=entries.get(otherId),pa=records.get(anchorId),pb=records.get(otherId);
  if(!a||!b||!pa||!pb||conflict(pa,pb)||apart(pa,pb))return false;
  a.historical_ids=uniq([...array(a.historical_ids),...array(b.historical_ids)]);
  if(!a.historical_id&&b.historical_id)a.historical_id=b.historical_id;
  a.aliasNames=uniq([...array(a.aliasNames),...array(b.aliasNames),b.cliente]);
  if(!a.banco)a.banco=b.banco;
  for(const k of ['processos','vendas','negocios','receber','ocorrencias','situacoes','complementos'])a[k]=[...array(a[k]),...array(b[k])];
  a.identityEvidence=[...array(a.identityEvidence),...array(b.identityEvidence),{alias:b.cliente,evidencia:evidence,...(decision?{decisionId:decision.id}:{})}];
  a.identityReview=!!a.identityReview||!!b.identityReview;
  const next=profile(a,canonicalName);next.refs=uniq([...pa.refs,...pb.refs,...next.refs]);
  records.set(anchorId,next);a.identityRefs=next.refs;a.identityRef=next.refs[0]||null;
  for(const r of next.refs)owners.set(r,anchorId);
  records.delete(otherId);entries.delete(otherId);return true
 }
 // Apply saved operator decisions before any automatic evidence matching.
 const links=active.filter(d=>d.decisao==='vincular').sort((a,b)=>String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)));
 for(const d of links){const a=owners.get(d.principal_ref),b=owners.get(d.alias_ref);if(a&&b)merge(a,b,'Vínculo registrado: '+String(d.motivo||'Conferência de identidade'),d)}
 const signals=new Map();
 for(const [id,p] of records){for(const x of p.docs)if(validCpf(x))indexAdd(signals,'cpf:'+x,id);for(const x of p.phones)indexAdd(signals,'tel:'+x,id);for(const x of p.emails)indexAdd(signals,'email:'+x,id)}
 const pairs=new Set();
 for(const [k,ids] of signals){if(ids.size!==2&& !k.startsWith('cpf:'))continue;const list=[...ids];if(list.length>30)continue;for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)pairs.add(pair(list[i],list[j]))}
 for(const key of pairs){
  const [a,b]=key.split('|'),pa=records.get(a),pb=records.get(b);if(!pa||!pb||conflict(pa,pb)||apart(pa,pb)||pa.divergent||pb.divergent)continue;
  const rel=relation(pa,pb);if(!rel||rel.familyConflict)continue;
  const sharedCpf=pa.docs.some(x=>validCpf(x)&&pb.docs.includes(x));
  const uniquePhone=pa.phones.some(x=>pb.phones.includes(x)&&signals.get('tel:'+x)?.size===2);
  const uniqueEmail=pa.emails.some(x=>pb.emails.includes(x)&&signals.get('email:'+x)?.size===2);
  const full=rel.exact&&pa.names.some(x=>x.length>=3&&pb.names.some(y=>y.join(' ')===x.join(' ')));
  if(!sharedCpf&&!(full&&(uniquePhone||uniqueEmail))&&!(uniquePhone&&uniqueEmail))continue;
  const evidence=sharedCpf?'CPF válido coincidente e nomes compatíveis':uniquePhone&&uniqueEmail?'Telefone e e-mail coincidentes e nomes compatíveis':'Nome completo e '+(uniquePhone?'telefone':'e-mail')+' coincidentes';
  const first=priority(entries.get(a))>=priority(entries.get(b))?a:b,second=first===a?b:a;
  merge(first,second,evidence);
 }
 // Indexed discovery keeps the review queue proportional to matching names, rather than all pairs.
 const namesIndex=new Map();for(const [id,p] of records)for(const n of p.names){indexAdd(namesIndex,'first:'+n[0],id);if(n.length>=3)indexAdd(namesIndex,'last:'+n.at(-1)+':'+n[1],id)}
 const possiblePairs=new Set();for(const ids of namesIndex.values()){const list=[...ids];for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)possiblePairs.add(pair(list[i],list[j]))}
 for(const key of possiblePairs){
  const [a,b]=key.split('|'),pa=records.get(a),pb=records.get(b);if(!pa||!pb||apart(pa,pb))continue;
  const rel=relation(pa,pb);if(!rel)continue;
  const blocked=conflict(pa,pb);
  const add=(self,other)=>{const c=entries.get(self),o=entries.get(other);c.identityCandidates.push({id:o.id,ref:o.identityRef,cliente:o.cliente,basis:rel.basis,blocked,reason:blocked?'Documentos divergentes':rel.familyConflict?'Sufixo familiar diferente':'Conferir identidade na origem',...counts(o)})};
  add(a,b);add(b,a)
 }
 for(const d of active){
  const a=owners.get(d.principal_ref),b=owners.get(d.alias_ref);if(!a||!b)continue;
  const row={...d,applied:d.decisao==='separar'?a!==b:a===b};
  for(const id of new Set([a,b]))entries.get(id)?.identityDecisions.push(row);
 }
 for(const c of entries.values())c.identityCandidates.sort((a,b)=>Number(a.blocked)-Number(b.blocked)||b.processos-a.processos||b.vendas-a.vendas||a.cliente.localeCompare(b.cliente,'pt-BR'));
 return entries;
}
export async function saveIdentityDecision(db,company,principalRef,aliasRef,decisao,motivo){
 if(!company||!principalRef||!aliasRef||principalRef===aliasRef||!['vincular','separar'].includes(decisao)||String(motivo||'').trim().length<8)throw Error('Informe o motivo da decisão (mínimo de 8 caracteres).');
 const {data,error}=await db.from('infinitum_decisoes_identidade_v1').insert({empresa_id:company,principal_ref:principalRef,alias_ref:aliasRef,decisao,motivo:String(motivo).trim()}).select('id').single();
 if(error||!data?.id)throw Error(error?.message||'Decisão não confirmada.');return data
}
export async function revokeIdentityDecision(db,company,id,motivo){
 if(!company||!id||String(motivo||'').trim().length<8)throw Error('Informe o motivo da revisão (mínimo de 8 caracteres).');
 const u=await db.auth.getUser();if(u.error||!u.data?.user?.id)throw Error('Sessão não validada.');
 const {data,error}=await db.from('infinitum_decisoes_identidade_v1').update({revogado_em:new Date().toISOString(),revogado_por:u.data.user.id,motivo_revogacao:String(motivo).trim()}).eq('empresa_id',company).eq('id',id).is('revogado_em',null).select('id').single();
 if(error||!data?.id)throw Error(error?.message||'Revisão não confirmada.');return data
}
