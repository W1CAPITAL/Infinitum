// Shared by the web app and Edge Functions. Findings are source-linked indications,
// not independently verified outcomes, enforceability decisions or financial promises.
const entities={nbsp:' ',amp:'&',quot:'"',apos:"'",aacute:'á',agrave:'à',acirc:'â',atilde:'ã',auml:'ä',ccedil:'ç',eacute:'é',ecirc:'ê',egrave:'è',iacute:'í',icirc:'î',iuml:'ï',oacute:'ó',ocirc:'ô',otilde:'õ',ouml:'ö',uacute:'ú',ucirc:'û',uuml:'ü',ordm:'º',ordf:'ª',sect:'§',deg:'°'};
const decode=v=>String(v??'').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(m,k)=>{
 if(k[0]==='#'){const n=k[1]?.toLowerCase()==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);return Number.isFinite(n)?String.fromCodePoint(n):m;}
 return entities[k.toLowerCase()]??m;
});
const plain=v=>decode(v).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,16000);
const fold=v=>plain(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const day=v=>/^\d{4}-\d{2}-\d{2}/.test(String(v||''))?String(v).slice(0,10):null;
const cnj=v=>String(v||'').replace(/\D/g,'');
const source=v=>({djen:'DJEN',datajud:'DataJud',cadastro:'Cadastro/CRM'})[String(v||'').toLowerCase()]||null;
const aid='(?:justica gratuita|gratuidade (?:da|de) justica|assistencia judiciaria gratuita|gratuidade processual)';
const aidAction='(?:o |a |os |as )?(?:pedido (?:de |da )?|beneficios? (?:de |da |do )?|benesses? (?:de |da )?|beneficio (?:de |da )?)?';
const action=(verb,after=aid)=>new RegExp('\\b(?:'+verb+')\\s+'+aidAction+after+'\\b');
const afterAid=(verb)=>new RegExp('\\b'+aid+'\\s+(?:foi |esta |resta |ja |anteriormente )?(?:'+verb+')\\b');
const req=/\b(?:requer(?:eu|ido|imento)?|pleiteia|postula|pretende|alega|pugnando|caso|seja|eventual|hipotese)\b/;
const notDecision=/\b(?:jurisprudencia|precedente|ementa de outro|em outro processo|recurso contra|apelacao contra|sentenca recorrida)\b/;
const labels={deferida:'Concedida',mantida:'Mantida',indeferida:'Negada',revogada:'Revogada',parcial:'Parcialmente concedida',pendente:'Pendente',divergente:'Divergente',improcedente:'Improcedente',procedente:'Procedente',parcialmente_procedente:'Parcialmente procedente',sem_merito:'Extinto sem mérito',nao_conhecido:'Não conhecido',desprovido:'Desprovido',provido:'Provido',parcialmente_provido:'Parcialmente provido',certificado:'Certificado',determinado:'Determinado',definitivo:'Definitivo',provisorio:'Provisório',sem_valor_reconhecido_no_recorte:'Sem valor reconhecido no recorte',restituicao_determinada:'Restituição determinada',pagamento_mencionado:'Pagamento a conferir',honorarios_fixados:'Honorários fixados',recurso_incompativel:'Recurso incompatível',prazo_sem_manifestacao:'Prazo sem manifestação'};
export const judicialFindingLabel=value=>labels[value]||'Não identificado';
function finding(value,e,excerpt,extra={}){return {value,source:source(e.source),date:day(e.date),checkedAt:e.checked_at||e.checkedAt||null,url:e.url||e.link||null,excerpt:plain(excerpt).slice(0,440),basis:e.basis||'indicio_textual',...extra};}
function classifyAid(t){
 const term='(?:justica gratuita|gratuidade (?:da|de) justica|gratuidade processual|assistencia judiciaria gratuita|\\bajg\\b|\\bjg\\b)';
 const object='(?:(?:o|a|os|as|do|da|dos|das)\\s+)?(?:(?:pedido|beneficio|beneficios|concessao|requerimento)\\s+(?:(?:de|da|do|dos|das)\\s+)?){0,3}'+term;
 const negative=new RegExp('\\b(?:indefiro|indeferi|nego|neguei|indeferid[ao]|negad[ao])\\b.{0,180}\\b'+object+'\\b');
 if(negative.test(t)||new RegExp('\\b'+term+'.{0,120}\\b(?:indeferid[ao]|negad[ao])\\b').test(t))return 'indeferida';
 const revoked=new RegExp('\\b(?:revogo|revogar|revogacao|revogad[ao])\\b.{0,160}\\b'+object+'\\b');
 if(revoked.test(t)||new RegExp('\\b'+term+'.{0,120}\\brevogad[ao]\\b').test(t))return 'revogada';
 if(new RegExp('\\b(?:defiro|concedo)\\s+parcialmente\\b.{0,180}\\b'+object+'\\b').test(t)||new RegExp('\\b'+term+'.{0,120}\\bparcialmente (?:deferid[ao]|concedid[ao])\\b').test(t))return 'parcial';
 if(new RegExp('\\b(?:defiro|concedo|deferi|deferid[ao]|concedid[ao])\\b.{0,180}\\b'+object+'\\b').test(t)||
    new RegExp('\\b'+term+'.{0,140}\\b(?:deferid[ao]|concedid[ao])\\b').test(t)||
    new RegExp('\\bbeneficiari[oa] (?:da |de )'+term).test(t))return 'deferida';
 if(new RegExp('\\b(?:mantenho|mantida|mantido|preservada|preservado)\\b.{0,160}\\b'+object+'\\b').test(t)||
    new RegExp('\\b'+term+'.{0,120}\\b(?:mantid[ao]|preservad[ao])\\b').test(t)||
    new RegExp('\\b(?:rejeito|afasto)\\b.{0,100}\\b(?:impugnacao|pedido de revogacao)\\b.{0,100}\\b'+term+'\\b').test(t))return 'mantida';
 if(new RegExp('\\b(?:para apreciacao|apreciacao do pedido|analise do pedido|solicita|solicitacao|requer|requerimento|pugnando|pleiteia|postula|pedido de|aguardando|documentacao|documentos|juntar documentos|comprovar hipossuficiencia|apresentar documentos|intime.se|determino)\\b.{0,180}\\b'+object+'\\b').test(t)||
    new RegExp('\\b'+term+'.{0,120}\\b(?:pendente|solicitad[ao]|requerid[ao])\\b').test(t))return 'pendente';
 if(req.test(t)&&new RegExp('\\b'+object+'\\b').test(t))return 'pendente';
 return null;
}
export function buildJudicialProfile(events=[]){
 const result={version:1,legalAid:null,verdict:null,appeal:null,attorneyFees:null,finality:null,archive:null,financial:null,alerts:[],conflicts:[],requiresReview:true};
 const valid=(Array.isArray(events)?events:[]).filter(e=>e&&source(e.source)&&e.demo!==true&&(e.official!==false||String(e.source).toLowerCase()==='cadastro')&&(day(e.date)||String(e.source).toLowerCase()==='cadastro')).map(e=>({...e,text:plain(e.text||[e.title,e.description].filter(Boolean).join(' '))})).filter(e=>e.text).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
 if(new Set(valid.map(e=>cnj(e.number||e.process_number)).filter(n=>n.length===20)).size>1){result.conflicts.push('cnj');return result;}
 function add(key,value,e,excerpt,extra={}){
  if(!value)return;
  const next=finding(value,e,excerpt,extra),old=result[key];
  if(!old){result[key]=next;return;}
  if(old.date===next.date&&old.value!==next.value){
   if(key==='legalAid'&&['deferida','mantida'].includes(old.value)&&['deferida','mantida'].includes(next.value))return;
   if(!result.conflicts.includes(key))result.conflicts.push(key);
   result[key]={...old,value:'divergente',alternatives:[...(old.alternatives||[old]),next]};
  }
 }
 for(const e of valid){
  const clauses=e.text.split(/(?:[.;!?](?=\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ])|\n)/).map(x=>x.trim()).filter(Boolean);
  for(const raw of clauses){
   const t=fold(raw);if(notDecision.test(t))continue;
   const otherParty=/\b(?:parte devedora|parte executada|parte requerida|parte contraria|parte re|ao reu|a re|do reu|da re|ao requerido|a requerida|ao executado|a executada)\b/.test(t);
   const clientParty=/\b(?:parte autora|autor|autora|requerente|exequente|apelante|cliente)\b/.test(t);   if(otherParty&&!clientParty)continue;
   const direct=['deferida','indeferida','mantida','revogada','parcial','pendente'].includes(e.legalAidValue)?e.legalAidValue:null;
   add('legalAid',direct||classifyAid(t),e,raw,{basis:e.basis||'indicio_textual'});
   if(String(e.source).toLowerCase()==='cadastro')continue;
   if(!req.test(t)){
    let v=null;
    if(/\b(?:julgo|julgad[oa]s?)\s+(?:os pedidos\s+)?(?:parcialmente procedentes?|procedentes? em parte)/.test(t))v='parcialmente_procedente';
    else if(/\b(?:julgo|julgad[oa]s?)\s+(?:os pedidos\s+)?improcedentes?/.test(t))v='improcedente';
    else if(/\b(?:julgo|julgad[oa]s?)\s+(?:os pedidos\s+)?procedentes?/.test(t))v='procedente';
    // An execution may end without merits without changing the underlying judgment.
    else if(/\b(?:julgo extinto|extincao do processo)\b.{0,100}\bsem resolucao d[oe] merito\b/.test(t)&&!/execucao|cumprimento/.test(t))v='sem_merito';
    add('verdict',v,e,raw);
    const appeal=/\b(?:nao (?:se )?conhec(?:o|e|eram|ido|imento)|recurso nao conhecido)\b/.test(t)&&/\b(?:recurso|apelacao|apelo)\b/.test(t)?'nao_conhecido':/\b(?:nego provimento|recurso desprovido|negaram provimento)\b/.test(t)?'desprovido':/\b(?:dou parcial provimento|recurso parcialmente provido)\b/.test(t)?'parcialmente_provido':/\b(?:dou provimento|recurso provido|deram provimento)\b/.test(t)?'provido':null;
    add('appeal',appeal,e,raw);
    if(/\b(?:transitou em julgado|transito em julgado certificado|certidao de transito em julgado)\b/.test(t)&&!/\b(?:apos|aguarde|antes|quando|com o transito)\b/.test(t)){
     const m=t.match(/(?:transitou em julgado|transito em julgado)\s+em\s+(\d{2})\/(\d{2})\/(\d{4})/);
     add('finality','certificado',e,raw,{effectiveDate:m?m[3]+'-'+m[2]+'-'+m[1]:null});
    }
    if(/\b(?:arquivamento definitivo|arquivado definitivamente|arquivados definitivamente)\b/.test(t))add('archive','definitivo',e,raw);
    else if(/\b(?:arquivamento provisorio|arquivado provisoriamente)\b/.test(t))add('archive','provisorio',e,raw);
    else if(/\b(?:arquivem.se|determino o arquivamento)\b/.test(t))add('archive','determinado',e,raw);
    if(/\b(?:condeno|condenad[oa]|determino)\b.{0,150}\b(?:restituicao|devolucao)\b/.test(t))add('financial','restituicao_determinada',e,raw);
   }
   if(/\bhonorarios\b/.test(t)&&/\b(?:fix[oa]|fixados|majorados|majoro|condeno|devidos|sucumbenciais)\b/.test(t)&&!req.test(t)){
    const m=t.match(/honorarios.{0,170}?(\d{1,2}(?:[.,]\d{1,2})?)\s*%/),n=m?Number(m[1].replace(',','.')):null;
    add('attorneyFees','honorarios_fixados',e,raw,{percentage:n,suspended:/suspensao da exigibilidade|exigibilidade suspensa|cobranca suspensa/.test(t)?true:null});
   }
   if(/\b(?:razoes recursais|razoes do (?:apelo|recurso)|peca recursal)\b/.test(t)&&/\b(?:estranhas? a lide|desvinculadas?|dissociadas?|alheias?|desconexas?|incompativeis?)\b/.test(t)&&!result.alerts.some(a=>a.value==='recurso_incompativel'))result.alerts.push(finding('recurso_incompativel',e,raw));
   if(/\b(?:decorreu|transcorreu) o prazo\b.{0,100}\bsem manifestacao\b/.test(t)&&!result.alerts.some(a=>a.value==='prazo_sem_manifestacao'))result.alerts.push(finding('prazo_sem_manifestacao',e,raw));
  }
 }
 if(!result.financial&&result.verdict?.value==='improcedente'&&result.finality?.value==='certificado'&&!result.conflicts.length&&(!result.appeal||['nao_conhecido','desprovido'].includes(result.appeal.value)))result.financial={...result.verdict,value:'sem_valor_reconhecido_no_recorte'};
 return result;
}
export function judicialProfileFromProcess(row={}){
 const d=row?.dados&&typeof row.dados==='object'&&!Array.isArray(row.dados)?row.dados:{};
 const number=cnj(row.protocolo_ref||d.protocolo||d.numero_processo);
 const events=[];
 let raw=d.wa_djen_evidence??row.wa_djen_evidence??null;
 if(typeof raw==='string'){try{raw=JSON.parse(raw)}catch{raw=null}}
 if(raw&&typeof raw==='object'&&cnj(raw.cnj)===number&&raw.origin==='official-djen'&&plain(raw.text))events.push({source:'DJEN',number,date:raw.eventAt,checked_at:raw.checkedAt,text:raw.text,url:raw.link,official:true});
 const latest=String(row.djen_ultimo_resumo||d.djen_ultimo_resumo||'').trim();
 if(latest&&row.djen_ultima_data)events.push({source:'DJEN',number,date:row.djen_ultima_data,text:latest,checked_at:row.djen_consultado_em||d.djen_consultado_em});
 const hermesScans=Array.isArray(row.hermesScans)?row.hermesScans:[];
 let hermesEventCount=0,hermesStructuredCount=0;
 for(const scan of hermesScans){
  const aidFinding=scan?.legal_aid||scan?.findings?.legalAid||null;
  if(aidFinding&&typeof aidFinding==='object'&&['deferida','indeferida','mantida','revogada','parcial','pendente'].includes(String(aidFinding.value||'').toLowerCase())){
   events.push({source:aidFinding.source||'DJEN',number,date:aidFinding.date,checked_at:scan.checked_at,text:aidFinding.excerpt||aidFinding.text||'',url:aidFinding.url,legalAidValue:String(aidFinding.value).toLowerCase(),basis:'hermes_finding',official:true});
   hermesStructuredCount++;
  }
  for(const e of Array.isArray(scan?.events)?scan.events:[]){
   const eventNumber=cnj(e?.number||e?.process_number);
   if(eventNumber&&number&&eventNumber!==number)continue;
   const eventSource=source(e?.source||'DJEN');
   const text=plain(e?.text||e?.description||e?.title||'');
   if(!eventSource||!text)continue;
   events.push({source:eventSource,number,date:e.date||e.at,checked_at:scan.checked_at||e.checked_at,text,url:e.url||e.link,official:true,basis:'hermes_event'});
   hermesEventCount++;
  }
 }
 const notes=[row.observacoes,d.observacoes,d.observacao,d.evento_resumo,d.ai_evento_resumo,d.ai_motivo_alerta,d.ai_flags_label].filter(x=>typeof x==='string'&&x.trim());
 let internalJgMentions=0;
 for(const note of notes){
  if(/(?:gratuidade|justica gratuita|assistencia judiciaria|\bajg\b|\bjg\b)/.test(fold(note)))internalJgMentions++;
  const m=note.match(/(?:publica[cç][aã]o|decis[aã]o|documento judicial|movimenta[cç][aã]o comunicada)\D{0,35}(\d{2}\/\d{2}\/\d{4})/i);
  const date=m?m[1].split('/').reverse().join('-'):null;
  events.push({source:'Cadastro',number,date,text:note,official:false,basis:'registro_interno'});
 }
 const profile=buildJudicialProfile(events);
 profile.clientName=String(row.cliente||d.cliente||'').trim()||null;
 profile.evidenceCoverage={official:events.filter(e=>e.source==='DJEN'&&e.official!==false).length,internal:events.filter(e=>e.source==='Cadastro').length,internalJgMentions,hermesScans:hermesScans.length,hermesEvents:hermesEventCount,hermesStructured:hermesStructuredCount};
 return profile;
}
export function profilesFromSnapshots(snapshots=[]){
 const groups=new Map();
 for(const s of Array.isArray(snapshots)?snapshots:[]){
  const n=cnj(s?.process_number);if(n.length!==20||!s.payload||s.payload.ok===false||s.payload.demo===true||s.payload.official===false||!Array.isArray(s.payload.items))continue;
  if(!groups.has(n))groups.set(n,[]);
  for(const e of s.payload.items){if(!e||e.demo===true||e.official===false)continue;const en=cnj(e.process_number||e.number);if(en.length===20&&en!==n)continue;groups.get(n).push({...e,source:e.source||s.source,number:n,checked_at:s.checked_at,text:[e.title,e.description,e.text,e.texto].filter(Boolean).join(' ')});}
 }
 return Object.fromEntries([...groups].map(([n,events])=>[n,buildJudicialProfile(events)]));
}
