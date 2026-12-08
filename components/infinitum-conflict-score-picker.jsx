'use client';
import {useId} from 'react';
import {CONFLICT_LEVELS,conflictLevel,validateConflictScore} from '../lib/infinitum-conflict-rating.mjs';

export default function InfinitumConflictScorePicker({
 value=null,onChange=()=>{},note='',onNoteChange=()=>{},disabled=false,
 showClear=true,compact=false
}){
 const rawId=useId().replace(/:/g,'');
 const sliderId='conflict-score-'+rawId;
 const noteId='conflict-note-'+rawId;
 const level=conflictLevel(value);
 const score=validateConflictScore(value);
 function change(next){
  onChange(validateConflictScore(next));
 }
 function clear(){
  onChange(null);
  onNoteChange('');
 }
 return <section className={'lx-conflict-picker'+(compact?' is-compact':'')} aria-label="Classificação de conflituosidade do atendimento">
  <div className="lx-conflict-picker-heading">
   <div><strong>Nível de conflituosidade (opcional)</strong><p>Classifique o atendimento de 0% a 100%. Passe o mouse sobre cada faixa para ver a orientação.</p></div>
   <strong className="lx-conflict-picker-current" aria-live="polite">{level?level.emoji+' '+score+'% · '+level.label:'Não avaliado'}</strong>
  </div>
  <div className="lx-conflict-picker-options">
   {CONFLICT_LEVELS.map(item=><button key={item.tone} type="button"
    className={'lx-conflict-picker-option '+(level?.tone===item.tone?'is-selected':'')}
    title={item.tooltip} aria-label={item.tooltip} aria-pressed={level?.tone===item.tone}
    disabled={disabled} onClick={()=>change(item.preset)}>
    <span aria-hidden="true">{item.emoji}</span><strong>{item.label}</strong><small>{item.min}–{item.max}%</small>
   </button>)}
  </div>
  <div className="lx-conflict-picker-slider">
   <label htmlFor={sliderId}>Percentual exato</label>
   <div className="lx-conflict-picker-value"><strong>{level?level.emoji+' '+score+'%':'Não avaliado'}</strong>{level&&<span>{level.label}</span>}</div>
   <input id={sliderId} type="range" min="0" max="100" step="1" value={score??50}
    disabled={disabled} aria-valuetext={level?score+'% · '+level.label:'Não avaliado'}
    onPointerDown={event=>{if(score==null)change(Number(event.currentTarget.value))}}
    onChange={event=>change(Number(event.target.value))}/>
   <div className="lx-conflict-picker-scale"><span>0% · Baixo</span><span>100% · Crítico</span></div>
   {level&&<p className="lx-conflict-picker-guidance" title={level.tooltip}>{level.tooltip}</p>}
  </div>
  <label className="lx-conflict-picker-note" htmlFor={noteId}>
   Justificativa objetiva {score==null?'(preencha se classificar)':'(obrigatória)'}
   <textarea id={noteId} value={note} onChange={event=>onNoteChange(event.target.value)}
    disabled={disabled} minLength={score==null?0:5} maxLength={1000}
    required={score!=null} placeholder="Registre fatos observáveis do atendimento, sem julgamentos pessoais."/>
  </label>
  {showClear&&score!=null&&<button type="button" className="inf-btn" disabled={disabled} onClick={clear}>Remover classificação</button>}
 </section>;
}
