'use client';
import {judicialFindingLabel} from '../supabase/functions/_shared/judicial-profile.mjs';

const fmt=date=>date?String(date).slice(0,10).split('-').reverse().join('/'):'Data não identificada';
const names=[['legalAid','Justiça gratuita'],['verdict','Mérito'],['appeal','Recurso'],['attorneyFees','Honorários'],['finality','Trânsito em julgado'],['archive','Arquivamento'],['financial','Resultado financeiro']];
function value(key,f,p){
 if(!f){if(key==='legalAid'){if(p?.evidenceCoverage?.hermesEvents>0||p?.evidenceCoverage?.internalJgMentions>0)return 'Menção sem decisão';if(p?.evidenceCoverage?.hermesScans>0||p?.evidenceCoverage?.official>0)return 'Sem evidência localizada';return 'Não consultado';}return 'Não identificado';}
 if(key==='attorneyFees')return (f.percentage==null?'Percentual não identificado':f.percentage+'%')+(f.suspended===true?' · exigibilidade suspensa':' · exigibilidade não determinada');
 if(key==='finality')return f.effectiveDate?fmt(f.effectiveDate):judicialFindingLabel(f.value)+' · data efetiva não identificada';
 return judicialFindingLabel(f.value);
}
export default function JudicialProfileFlags({profile,compact=false}){
 const p=profile||{};
 if(compact)return <div className="office-action-row" aria-label="Indícios do perfil jurídico">
  <span className="inf-badge" title={p.legalAid?.excerpt||'Sem decisão de gratuidade localizada nas fontes disponíveis'}>JG: {value('legalAid',p.legalAid,p)}</span>
  {p.verdict&&<span className="inf-badge">Mérito: {value('verdict',p.verdict)}</span>}
  {!!p.alerts?.length&&<span className="inf-badge">Auditoria: {p.alerts.length} alerta(s)</span>}
 </div>;
 return <section className="inf-panel" aria-label="Perfil jurídico processual">
  <h3>Perfil jurídico · indícios rastreáveis</h3>
  <p className="inf-note">Classificação textual das fontes disponíveis. Ausência de evidência não é negativa, pagamento ou perda do direito. Conferir o inteiro teor e a parte beneficiada.</p>
  <p className="inf-note">Cobertura: {p.evidenceCoverage?.hermesScans||0} registros Hermes/tribunal · {p.evidenceCoverage?.hermesEvents||0} eventos com menção · {p.evidenceCoverage?.hermesStructured||0} classificações estruturadas · {p.evidenceCoverage?.internalJgMentions||0} trechos internos com menção.</p>
  <div className="office-records">{names.map(([key,label])=><article className="office-record" key={key}>
   <strong>{label}: {value(key,p[key],p)}</strong>
   {p[key]&&<details><summary>{p[key].source} · {fmt(p[key].date)} · ver evidência</summary><p>{p[key].excerpt}</p>{p[key].alternatives?.map((a,i)=><p key={i}>{judicialFindingLabel(a.value)} · {a.source}: {a.excerpt}</p>)}</details>}
  </article>)}</div>
  {!!p.conflicts?.length&&<p role="status" className="inf-note error">Há informações divergentes. Conferência jurídica necessária.</p>}
  {(p.alerts||[]).map((a,i)=><article className="office-record" key={i}><strong>Auditoria: {judicialFindingLabel(a.value)}</strong><p>{a.source} · {fmt(a.date)} · {a.excerpt}</p></article>)}
 </section>;
}
