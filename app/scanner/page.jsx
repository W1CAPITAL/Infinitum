'use client';
import JudicialProfileFlags from '../../components/judicial-profile-flags';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {Radar,RefreshCw,ScanSearch,ShieldCheck,PauseCircle,CalendarDays,Scale,AlertTriangle,CheckCircle2,BookOpen} from 'lucide-react';
import SecuredWorkspace from '../../components/secured-workspace';
import {formatProcessNumber} from '../../lib/processos-oficiais.mjs';
import {shrinkOfficialResult} from '../../lib/judicial-triage.mjs';
import {buildScannerReview,sourceSummary} from '../../lib/blackhole-office-scanner.mjs';
import {browseOfficialDjenNumber} from '../../lib/blackhole-public-djen-browser.mjs';
import {withOfficialDeadline} from '../../supabase/functions/_shared/official-http.mjs';
import {withAuthDeadline} from '../../lib/auth-deadline.mjs';
import {scanRows,nextScanBatch} from '../../lib/infinitum-scanner-portfolio.mjs';
const label={confirmed:'Consulta confirmada',blocked_403:'Bloqueada (403)',rate_limited_429:'Limite atingido (429)',
 cooldown:'Em pausa',timeout:'Tempo esgotado',unavailable:'Indisponível',cached_previous:'Histórico confirmado (não atualizado)'};
function fmtDate(value){try{return new Date(value).toLocaleString('pt-BR')}catch{return String(value||'—')}}
function Scanner({db,session}){
 const [cases,setCases]=useState([]),[history,setHistory]=useState([]),[loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [portfolioReady,setPortfolioReady]=useState(false),[historyReady,setHistoryReady]=useState(false),[checkedSession,setCheckedSession]=useState(new Set());
 const [query,setQuery]=useState(''),[progress,setProgress]=useState({done:0,total:0}),[live,setLive]=useState([]);
 const [auto,setAuto]=useState(false),[scanBatch,setScanBatch]=useState('4'),[directCNJ,setDirectCNJ]=useState('');
 useEffect(()=>{const cnj=new URLSearchParams(window.location.search).get('cnj');if(cnj){setDirectCNJ(cnj);setQuery(cnj)}},[]);
 const active=useRef(false),aborter=useRef(null),autoRef=useRef(false),casesRef=useRef([]);
 const read=useCallback(async()=>{
  setLoading(true);setPortfolioReady(false);setHistoryReady(false);
  try{
   let company=null;
   if(process.env.NEXT_PUBLIC_LEXIS_SHARED_DB==='1'){
    const profile=await withAuthDeadline(db.from('usuarios').select('empresa_id').eq('auth_user_id',session.user.id).limit(2));
    if(profile.error||profile.data?.length!==1||!profile.data[0].empresa_id)throw Error('Empresa da sessão não confirmada.');
    company=profile.data[0].empresa_id;
   }
   const portfolio=company
    ?scanRows(db,'processos','id,protocolo_ref,cliente,tribunal,status_interno',{company}).then(rows=>rows.map(p=>({...p,process_number:p.protocolo_ref,title:p.cliente,status:p.status_interno})))
    :Promise.all([scanRows(db,'office_cases','id,process_number,title,tribunal,status'),scanRows(db,'crm_processes','id,process_number')]).then(rows=>rows.flat());
   const [casesResult,historyResult]=await Promise.allSettled([portfolio,withAuthDeadline(db.from('office_scan_runs').select('id,process_number,source_status,review,checked_at,trigger_mode').order('checked_at',{ascending:false}).limit(180),12000)]);
   if(casesResult.status==='rejected')throw casesResult.reason;
   const merged=new Map();
   for(const r of casesResult.value){
    try{const cnj=formatProcessNumber(r.process_number);
      if(!merged.has(cnj))merged.set(cnj,{...r,process_number:cnj,title:r.title||'Processo registrado'})}catch{}
   }
   const rows=[...merged.values()];
   setCases(rows);casesRef.current=rows;setPortfolioReady(true);
   if(historyResult.status==='fulfilled'&&!historyResult.value.error){setHistory(historyResult.value.data||[]);setHistoryReady(true);setError('')}else setError('Carteira disponível; histórico recente indisponível.');
  }catch(e){setCases([]);casesRef.current=[];setError('A carteira não pôde ser carregada: '+e.message)}
  finally{setLoading(false)}
 },[db,session.user.id]);
 useEffect(()=>{read()},[read]);
 useEffect(()=>{
  try{const v=window.localStorage.getItem('blackhole.scanner.auto.foreground');setAuto(v==='1')}catch{}
 },[]);
 function updateAuto(v){setAuto(v);try{window.localStorage.setItem('blackhole.scanner.auto.foreground',v?'1':'0')}catch{}}
 const filtered=useMemo(()=>cases.filter(x=>[x.process_number,x.title,x.tribunal].some(v=>String(v||'').toLowerCase().includes(query.toLowerCase()))),[cases,query]);
 const run=useCallback(async(list,mode='manual')=>{
  if(active.current||!list.length||!portfolioReady)return;
  active.current=true;setBusy(true);setError('');setNotice('');
  setProgress({done:0,total:list.length});setLive([]);
  const controller=new AbortController();aborter.current=controller;
  try{
   const {data:{session:s},error:se}=await withAuthDeadline(db.auth.getSession(),9500);
   if(se||!s?.access_token)throw Error('Sessão expirada. Faça login novamente.');
   let index=0,success=0,failed=0;
   for(const row of list){
    if(controller.signal.aborted)break;
    try{
     const answer=await withOfficialDeadline(async signal=>{const response=await fetch('/api/scanner',{method:'POST',headers:{Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},
      body:JSON.stringify({process_number:row.process_number,mode}),signal});
     const value=await response.json();
     if(!response.ok)throw Error(value.error||'Consulta não concluída.');return value;
     },{timeoutMs:75000,signal:controller.signal});
     if(!answer.ok)throw Error(answer.error||'Consulta não concluída.');
     const outcome={number:row.process_number,title:row.title||'Processo',...answer};
     setLive(items=>[outcome,...items].slice(0,35));
     if((answer.sourceStatus.availableSources??answer.sourceStatus.confirmedSources)>0)success++;else failed++;
    }catch(e){
     if(controller.signal.aborted)break;
     failed++;
     setLive(items=>[{number:row.process_number,title:row.title||'Processo',ok:false,error:e.message},...items].slice(0,35));
    }
    index++;setCheckedSession(old=>new Set([...old,row.process_number]));setProgress({done:index,total:list.length});
    if(failed>=3&&success===0)break;
    // Evita varreduras agressivas em IP compartilhado e preserva as fontes oficiais.
    if(index<list.length&&!controller.signal.aborted)await new Promise(resolve=>setTimeout(resolve,1100));
   }
   setNotice('Scanner: '+index+' processo(s) examinados; '+success+' com evidência oficial atual ou anterior (identificada); '+failed+' sem fonte confirmada. Eventos requerem revisão humana.');
   await read();
  }catch(e){setError(e.message)}finally{active.current=false;setBusy(false);aborter.current=null}
 },[db,read,portfolioReady]);
 async function directDjen(){
  if(active.current)return;
  let number;try{number=formatProcessNumber(directCNJ||filtered[0]?.process_number)}catch{setError('Escolha um CNJ cadastrado.');return}
  if(!cases.some(x=>x.process_number===number)){setError('CNJ não consta na carteira autorizada.');return}
  active.current=true;setBusy(true);setError('');setNotice('');
  try{
   const result=await browseOfficialDjenNumber({number});
   const review=buildScannerReview([{process_number:number,source:'djen',checked_at:result.checkedAt,payload:{items:result.items}}],{
    today:new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())});
   const sources={...sourceSummary({datajud:{ok:false,error:'Não consultado nesta operação.'},djen:result}),via:'navegador'};
   const saved=await db.from('crm_judicial_snapshots').upsert({
    actor_id:session.user.id,process_number:number,source:'djen',query_key:'default:default',
    checked_at:result.checkedAt,found:result.found,payload:shrinkOfficialResult(result)
   },{onConflict:'actor_id,process_number,source,query_key'});
   if(saved.error)throw Error('Consulta recebida mas não registrada como snapshot: '+saved.error.message);
   const audit=await db.from('office_scan_runs').insert({actor_id:session.user.id,process_number:number,
    trigger_mode:'manual',source_status:sources,review});
   setLive(old=>[{number,title:cases.find(x=>x.process_number===number)?.title||'Processo',
    ok:true,sourceStatus:sources,review,persisted:!audit.error,saveError:audit.error?.message||null},...old].slice(0,35));
   setNotice('DJEN consultado diretamente na API pública pelo navegador, com '+result.items.length+' publicação(ões). DataJud NÃO foi consultado nesta operação.'+
    (audit.error?' A trilha não foi gravada: '+audit.error.message:''));
   await read();
  }catch(e){setError('Consulta DJEN pelo navegador não confirmada: '+e.message)}
  finally{active.current=false;setBusy(false)}
 }
 const remaining=useMemo(()=>filtered.filter(x=>!checkedSession.has(x.process_number)),[filtered,checkedSession]);
 const runNext=()=>run(nextScanBatch(filtered,checkedSession,Number(scanBatch)),'manual');
 const runAll=()=>run(filtered,'manual');
 useEffect(()=>{
  if(!auto||!cases.length||!portfolioReady||!historyReady)return;
  // Scanner automático em PRIMEIRO PLANO; não promete execução em servidor após a aba fechar.
  let alive=true;
  const tick=()=>{
   if(!alive||document.visibilityState!=='visible'||active.current||!navigator.onLine)return;
   const last=new Set(history.filter(x=>{
    const age=Date.now()-Date.parse(x.checked_at);
    return age>=0&&age<30*60*1000;
   }).map(x=>x.process_number));
   const next=casesRef.current.filter(x=>!last.has(x.process_number)).slice(0,2);
   if(next.length)run(next,'foreground');
  };
  const id=window.setInterval(tick,15*60*1000);
  return()=>{alive=false;window.clearInterval(id)};
 },[auto,cases.length,history,run,portfolioReady,historyReady]);
 useEffect(()=>()=>aborter.current?.abort(),[]);
 const perNumber=new Set(history.map(x=>x.process_number));
 return <main className="inf-studio blackhole-scanner">
  <header className="inf-heading"><div><small>BLACKHOLE / HERMES · MONITORAMENTO OFICIAL</small>
   <h1><Radar size={26}/> Scanner DataJud + DJEN</h1>
   <p>Consulta os CNJs do escritório nas duas fontes oficiais, registra erros separadamente e identifica apenas indícios documentados.</p></div>
   <div className="inf-actions"><Link className="inf-btn" href="/processos">Processos</Link>
    <Link className="inf-btn" href="/gerador-processos">Gerar processos</Link>
    <button type="button" className="inf-btn" onClick={read} disabled={busy||loading}><RefreshCw size={14}/> Atualizar carteira</button></div>
  </header>
  <div className="inf-grid">
   <div className="inf-stat"><label>CNJs disponíveis</label><strong>{portfolioReady?cases.length:'—'}</strong></div>
   <div className="inf-stat"><label>Processos no histórico recente</label><strong>{historyReady?perNumber.size:'—'}</strong></div>
   <div className="inf-stat"><label>Examinados nesta sessão</label><strong>{checkedSession.size}</strong></div>
   <div className="inf-stat"><label>Execuções automáticas do servidor</label><strong>{historyReady?history.filter(x=>x.trigger_mode==='scheduled').length:'—'}</strong></div>
   <div className="inf-stat"><label>Execuções com aba aberta</label><strong>{historyReady?history.filter(x=>x.trigger_mode==='foreground').length:'—'}</strong></div>
   <div className="inf-stat"><label>Execuções manuais</label><strong>{historyReady?history.filter(x=>x.trigger_mode==='manual').length:'—'}</strong></div>
   <div className="inf-stat"><label>Restantes nesta execução</label><strong>{Math.max(0,progress.total-progress.done)}</strong></div>
  </div>
  <div className="inf-scanner-desk"><section className="inf-panel inf-scanner-control"><h2><ScanSearch size={17}/> Varredura de carteira</h2>
   <p>Os resultados oficiais ficam no Supabase com RLS. Consultas recentes são reutilizadas, e respostas 403/429 entram em pausa global. A execução automática desta tela ocorre enquanto a aba estiver aberta; o agendador da carteira compartilhada é independente. Uma fonte nunca substitui a confirmação da outra.</p>
   <div className="office-action-row blackhole-scanner-controls">
    <input className="inf-search" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Filtrar CNJ, tribunal ou caso" aria-label="Filtrar processos"/>
    <select aria-label="Tamanho do lote" value={scanBatch} onChange={e=>setScanBatch(e.target.value)}>
     <option value="2">2 processos</option><option value="4">4 processos</option><option value="8">8 processos</option>
    </select>
    <button type="button" className="inf-btn primary" disabled={busy||!remaining.length||loading||!portfolioReady} onClick={runNext}><ScanSearch size={14}/> Verificar próximo lote</button><button type="button" className="inf-btn" disabled={busy||!checkedSession.size} onClick={()=>setCheckedSession(new Set())}>Reiniciar seleção da sessão</button>
    <button type="button" className="inf-btn" disabled={busy||!filtered.length||loading} onClick={runAll}>Varrer toda a carteira carregada</button>
    {busy&&<button type="button" className="inf-btn" onClick={()=>aborter.current?.abort()}><PauseCircle size={14}/> Interromper</button>}
   </div>
   <div className="inf-scanner-session"><strong>{portfolioReady?filtered.length+' CNJs no filtro · '+remaining.length+' ainda não examinados nesta sessão':'Carteira indisponível ou em consulta'}</strong><small>O histórico mostrado contém até 180 execuções recentes. Uma falha de consulta não comprova ausência de movimentação.</small></div>
   <div className="office-action-row blackhole-scanner-browser">
    <label>DJEN por consulta pública no navegador
     <select value={directCNJ} onChange={e=>setDirectCNJ(e.target.value)} aria-label="Processo para DJEN pelo navegador">
      <option value="">Primeiro CNJ do filtro</option>
      {filtered.slice(0,100).map(c=><option key={c.process_number} value={c.process_number}>{c.process_number} · {String(c.title||'').slice(0,45)}</option>)}
     </select>
    </label>
    <button type="button" className="inf-btn" onClick={directDjen} disabled={busy||!filtered.length}>
     Consultar DJEN pelo meu navegador
    </button>
    <a className="inf-btn" href="https://comunica.pje.jus.br/" target="_blank" rel="noopener noreferrer">Portal oficial Comunica PJe</a>
   </div>
   <p className="office-hint">Consulta pública direta inspirada no LexisPredict. O navegador pode ter acesso quando a infraestrutura de nuvem recebe 403; depende do CORS e das permissões oficiais. Não contorna CAPTCHA ou bloqueios.</p>
   <label className="blackhole-scanner-opt"><input type="checkbox" checked={auto} onChange={e=>updateAuto(e.target.checked)}/>
    <span>Verificar automaticamente até 2 processos pendentes a cada 15 minutos <strong>enquanto esta aba estiver aberta</strong></span>
   </label>
   {busy&&<div className="blackhole-scanner-progress"><div style={{width:progress.total?(progress.done/progress.total*100)+'%':'0%'}}/>
    <p>{progress.done} de {progress.total} · consultas em andamento</p></div>}
   {loading&&<p role="status">Carregando carteira autorizada...</p>}
   {error&&<p role="alert" className="inf-note error">{error}</p>}
   {notice&&<p role="status" className="inf-note">{notice}</p>}
  </section>
  <div className="inf-scanner-results">{!!live.length&&<section className="inf-panel"><h2>Resultado da execução atual</h2>
   <div className="office-records">{live.map((r,i)=><article key={r.number+'-'+i} className="office-record">
    <strong>{r.title} · {r.number}</strong>
    {r.ok?<><p><CheckCircle2 size={14}/> DataJud: {label[r.sourceStatus?.datajud?.status]||'—'} · DJEN: {label[r.sourceStatus?.djen?.status]||'—'}</p>
     {(r.sourceStatus?.djen?.error||r.sourceStatus?.datajud?.error)&&<p>Motivos: {[r.sourceStatus?.djen?.error&&'DJEN: '+r.sourceStatus.djen.error,r.sourceStatus?.datajud?.error&&'DataJud: '+r.sourceStatus.datajud.error].filter(Boolean).join(' · ')}</p>}
     <p>{r.review?.hearings?.length||0} possíveis audiências futuras · {r.review?.verdicts?.length||0} atos de julgamento para revisar · {r.review?.confirmedOfficialEvents||0} movimentos/publicações recebidos</p>
     <JudicialProfileFlags compact profile={r.review?.judicialProfiles?.[String(r.number||r.process_number||'').replace(/\D/g,'')]}/>
     <small>Retorno sugerido: revisar em {r.review?.nextReturnDays||30} dia(s) — não é prazo judicial.</small>
     {!r.persisted&&<p className="inf-note error">{r.saveError||'Não foi possível registrar o histórico.'}</p>}
     </>:<p className="inf-note error">{r.error||'Fontes indisponíveis'}</p>}
   </article>)}</div></section>}
  <section className="inf-panel"><div className="inf-toolbar"><h2><BookOpen size={17}/> Histórico de consultas rastreáveis</h2>
   <button className="inf-btn" onClick={read} disabled={busy}>Atualizar registros</button></div>
   {!history.length?<div className="inf-empty">Não há varreduras registradas. Escolha Verificar lote para consultar os primeiros CNJs.</div>:
   <div className="office-records">{history.slice(0,70).map(r=><article key={r.id} className="office-record">
    <div className="office-action-row"><strong>{r.process_number}</strong><small>{fmtDate(r.checked_at)} · {r.trigger_mode==='scheduled'?'Agendado pelo servidor':r.trigger_mode==='foreground'?'Enquanto aba aberta':r.trigger_mode==='manual'?'Manual':'Modo não identificado'}</small></div>
    <p>DataJud: {label[r.source_status?.datajud?.status]||'—'} · DJEN: {label[r.source_status?.djen?.status]||'—'}</p>
    <div className="office-action-row">
     {(r.review?.hearings||[]).slice(0,2).map((h,i)=><span className="inf-badge" key={'h'+i}><CalendarDays size={12}/> {h.date} {h.time||''} · a confirmar</span>)}
     {(r.review?.verdicts||[]).slice(0,2).map((v,i)=><span className="inf-badge" key={'v'+i}><Scale size={12}/> {v.label||'Decisão possível'}</span>)}
     {!!r.review?.enforcement?.length&&<span className="inf-badge">Possível cumprimento/execução</span>}
     {!!r.review?.fees?.length&&<span className="inf-badge">Honorários mencionados</span>}
    </div>
    <JudicialProfileFlags compact profile={r.review?.judicialProfiles?.[String(r.process_number||'').replace(/\D/g,'')]}/>
    <small>{r.review?.returnReason||'Nenhuma recomendação registrada.'}</small>
   </article>)}</div>}
  </section>
  </div></div><p className="inf-note"><ShieldCheck size={14}/> O scanner reutiliza fontes públicas CNJ, não acessa autos protegidos por certificado e não executa peticionamento, contato ou alteração de prazos automaticamente.</p>
 </main>
}
export default function ScannerPage(){return <SecuredWorkspace active="Scanner judicial">{({db,session})=><Scanner db={db} session={session}/>}</SecuredWorkspace>}
