'use client';
import {useEffect,useMemo,useState} from 'react';
import {CONFLICT_LEVELS,conflictLevel,validateConflictScore} from '../lib/infinitum-conflict-rating.mjs';

const date=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date(value)):'Data não registrada';

export default function InfinitumConflictRating({db,company,client,history=[],onSaved}){
 const records=useMemo(()=>[...history].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))),[history]);
 const current=records[0]||null;
 const [score,setScore]=useState(current?.score??0);
 const [note,setNote]=useState('');
 const [dirty,setDirty]=useState(false);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState('');
 const level=conflictLevel(score);
 const currentLevel=current?.score==null?null:conflictLevel(current.score);

 useEffect(()=>{
  setScore(current?.score??0);
  setNote('');
  setDirty(false);
  setMessage('');
 },[current?.id]);

 async function persist(nextScore,description){
  if(!db?.rpc||!company||!client?.id||saving)return;
  setSaving(true);setMessage('');
  try{
   const checked=validateConflictScore(nextScore);
   const {data,error}=await db.rpc('infinitum_registrar_nivel_conflito',{
    p_client_ref:String(client.id),
    p_client_name:String(client.cliente||'Cliente não identificado'),
    p_score:checked,
    p_note:String(description||'').trim()||null
   });
   if(error||data?.ok!==true)throw Error(error?.message||'O banco não confirmou a classificação.');
   setNote('');setDirty(false);
   setMessage(checked==null?'Classificação removida e registrada no histórico.':'Classificação salva e registrada no histórico.');
   await onSaved?.();
  }catch(error){setMessage('Não foi possível salvar: '+error.message)}
  finally{setSaving(false)}
 }
 function choose(value){setScore(value);setDirty(true);setMessage('')}
 async function save(event){event.preventDefault();if(!dirty||note.trim().length<5)return;await persist(score,note)}
 async function clear(){await persist(null,'Classificação removida pelo responsável autorizado.');}

 return <article className="ii-profile-record ii-conflict-rating" aria-label="Nível de conflituosidade no atendimento">
  <div className="ii-conflict-heading"><div><h3>Nível de conflituosidade no atendimento</h3><p>Avaliação operacional contextual, revisável e baseada em fatos observáveis — não é atributo permanente da pessoa nem conclusão judicial.</p></div>
   <div className="ii-conflict-current" aria-live="polite">{currentLevel?<><strong>{currentLevel.emoji} {current.score}%</strong><span>{currentLevel.label}</span></>:<><strong>—</strong><span>Não avaliado</span></>}</div>
  </div>
  <form onSubmit={save}>
   <fieldset disabled={saving}>
    <legend>Escolha uma faixa ou ajuste o percentual exato</legend>
    <div className="ii-conflict-options">
     {CONFLICT_LEVELS.map(item=><button key={item.tone} type="button" className={'ii-conflict-option '+(level?.tone===item.tone?'is-selected':'')} title={item.tooltip} aria-label={item.tooltip} aria-pressed={level?.tone===item.tone} onClick={()=>choose(item.preset)}>
      <span aria-hidden="true">{item.emoji}</span><strong>{item.label}</strong><small>{item.min}–{item.max}%</small>
     </button>)}
    </div>
    <div className="ii-conflict-slider">
     <label htmlFor="ii-conflict-score">Percentual de conflituosidade</label>
     <div className="ii-conflict-value"><strong>{level?.emoji} {score}%</strong><span>{level?.label}</span></div>
     <input id="ii-conflict-score" type="range" min="0" max="100" step="1" value={score} onChange={event=>choose(Number(event.target.value))} aria-valuetext={score+'% · '+(level?.label||'Não classificado')}/>
     <div className="ii-conflict-scale"><span>0% · Baixo</span><span>100% · Crítico</span></div>
     {level&&<p className="ii-conflict-guidance" title={level.tooltip}>{level.tooltip}</p>}
    </div>
    <label className="ii-conflict-note">Motivo objetivo / ocorrência observada
     <textarea value={note} onChange={event=>setNote(event.target.value)} minLength={5} maxLength={1000} placeholder="Registre fatos observáveis, como divergências recorrentes, escalonamentos ou impasses. Evite opiniões pessoais."/>
    </label>
   </fieldset>
   <div className="ii-conflict-actions">
    <button type="submit" className="inf-btn primary" disabled={saving||!dirty||note.trim().length<5}>{saving?'Salvando…':'Salvar classificação'}</button>
    {current?.score!=null&&<button type="button" className="inf-btn" disabled={saving} onClick={clear}>Limpar classificação</button>}
   </div>
  </form>
  {message&&<p role="status" className="inf-note">{message}</p>}
  <details className="ii-source-details">
   <summary>Histórico de avaliações ({records.length})</summary>
   {records.length?records.slice(0,20).map(record=>{
    const item=record.score==null?null:conflictLevel(record.score);
    return <div className="ii-conflict-history-item" key={record.id}>
     <strong>{item?item.emoji+' '+record.score+'% · '+item.label:'Classificação removida'}</strong>
     <small>{date(record.created_at)} · {record.assessed_by_name||'Responsável não identificado'}</small>
     {record.note&&<p>{record.note}</p>}
    </div>
   }):<p>Nenhuma avaliação registrada.</p>}
  </details>
 </article>;
}
