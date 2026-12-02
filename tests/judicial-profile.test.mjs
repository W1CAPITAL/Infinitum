import test from 'node:test';
import assert from 'node:assert/strict';
import {buildJudicialProfile,profilesFromSnapshots} from '../supabase/functions/_shared/judicial-profile.mjs';
const event=(text,date='2026-08-11')=>({source:'DJEN',date,text});
test('does not infer denial from a denied challenge to legal aid',()=>{
 const r=buildJudicialProfile([event('Rejeito a impugnação à gratuidade da justiça. Mantenho o benefício da justiça gratuita.')]);
 assert.equal(r.legalAid.value,'mantida');
});
test('requests are not grants, and unknown is not denial',()=>{
 assert.equal(buildJudicialProfile([event('A parte requer a concessão da justiça gratuita.')]).legalAid.value,'pendente');
 assert.equal(buildJudicialProfile([event('Indefiro o pedido de tutela de urgência. Defiro a justiça gratuita.')]).legalAid.value,'deferida');
});
test('revocation supersedes grant, while a newer unrelated act preserves it',()=>{
 const r=buildJudicialProfile([event('Defiro a justiça gratuita.','2025-01-01'),event('Revogo os benefícios da justiça gratuita.','2026-01-01'),event('Intime-se.','2026-08-01')]);
 assert.equal(r.legalAid.value,'revogada');
});
test('identifies adverse judgment, appeal error, suspended fees, and finality independently',()=>{
 const r=buildJudicialProfile([event('Julgo improcedentes os pedidos. Condeno o autor aos honorários advocatícios, fixados em 10% do valor da causa.','2025-08-19'),event('Não se conhece do recurso, majorados os honorários advocatícios para 15% sobre o valor da causa, observada a suspensão da exigibilidade em razão da gratuidade de justiça deferida. Razões recursais manifestamente estranhas à lide.','2026-06-25'),event('Certifico que o acórdão transitou em julgado em 28/07/2026.','2026-07-29'),event('Arquivem-se os autos.','2026-08-11')]);
 assert.equal(r.verdict.value,'improcedente');assert.equal(r.appeal.value,'nao_conhecido');assert.equal(r.attorneyFees.percentage,15);assert.equal(r.attorneyFees.suspended,true);assert.equal(r.finality.effectiveDate,'2026-07-28');assert.equal(r.archive.value,'determinado');assert.equal(r.alerts[0].value,'recurso_incompativel');assert.equal(r.financial.value,'sem_valor_reconhecido_no_recorte');
});
test('do not classify a hypothetical or requested judgment as a judgment',()=>{
 assert.equal(buildJudicialProfile([event('Requer que sejam julgados procedentes os pedidos, no valor da causa de R$ 3.000,00.')]).verdict,null);
 assert.equal(buildJudicialProfile([event('Caso haja trânsito em julgado, arquivem-se os autos.')]).finality,null);
});
test('conflicting outcomes on the same date are flagged, never silently chosen',()=>{
 const r=buildJudicialProfile([event('Defiro a justiça gratuita.'),event('Indefiro a justiça gratuita.')]);assert.equal(r.legalAid.value,'divergente');assert.ok(r.conflicts.includes('legalAid'));
});
test('profiles are isolated by CNJ and exclude demo sources',()=>{
 const a='0000001-00.2026.8.26.0000',b='0000002-00.2026.8.26.0000';
 const snap=(number,text,demo=false)=>({process_number:number,source:'djen',payload:{demo,items:[{title:text,date:'2026-08-11'}]}});
 const profiles=profilesFromSnapshots([snap(a,'Defiro a justiça gratuita.'),snap(b,'Indefiro a justiça gratuita.'),snap(a,'Revogo a justiça gratuita.',true)]);
 assert.equal(profiles[a.replace(/\D/g,'')].legalAid.value,'deferida');assert.equal(profiles[b.replace(/\D/g,'')].legalAid.value,'indeferida');
});

import {judicialProfileFromProcess} from '../supabase/functions/_shared/judicial-profile.mjs';
test('recognizes explicit eproc denial of the request to grant free legal aid',()=>{
 const p=judicialProfileFromProcess({protocolo_ref:'4005812-41.2026.8.26.0099',dados:{wa_djen_evidence:{cnj:'40058124120268260099',origin:'official-djen',eventAt:'2026-10-19',text:'INDEFIRO o pedido de concessão da Justiça Gratuita. DETERMINO O CANCELAMENTO DA DISTRIBUIÇÃO.'}}});
 assert.equal(p.legalAid.value,'indeferida');assert.equal(p.legalAid.source,'DJEN');
});
test('internal observation remains labeled as CRM evidence and can mark documentation pending',()=>{
 const p=judicialProfileFromProcess({protocolo_ref:'0017243-28.2026.8.16.0194',observacoes:'SOLICITAÇÃO DA DOCUMENTAÇÃO DA JG'});
 assert.equal(p.legalAid.value,'pendente');assert.equal(p.legalAid.source,'Cadastro/CRM');assert.equal(p.legalAid.basis,'registro_interno');
});

test('reads the Hermes structured legal-aid finding attached to the same process',()=>{
 const p=judicialProfileFromProcess({
  protocolo_ref:'4010843-96.2026.8.26.0566',
  hermesScans:[{checked_at:'2026-12-02T11:00:00Z',findings:{legalAid:{
   value:'deferida',source:'DJEN',date:'2026-09-25',
   excerpt:'Defiro os benefícios da justiça gratuita à parte autora.',
   url:'https://court.example/doc'
  }},events:[]}]
 });
 assert.equal(p.legalAid.value,'deferida');
 assert.equal(p.legalAid.source,'DJEN');
 assert.equal(p.legalAid.url,'https://court.example/doc');
});
test('reads historical legal-aid events collected by Hermes, not only the latest movement',()=>{
 const p=judicialProfileFromProcess({
  protocolo_ref:'5027885-74.2026.8.21.0019',
  hermesScans:[{checked_at:'2026-12-02T11:00:00Z',findings:{legalAid:null},events:[
   {source:'DJEN',date:'2026-11-10',text:'Intimação realizada no sistema eproc.'},
   {source:'DJEN',date:'2026-10-22',text:'Defiro o pedido de AJG. Os requisitos para a concessão da tutela de urgência não se encontram presentes.'}
  ]}]
 });
 assert.equal(p.legalAid.value,'deferida');
 assert.equal(p.legalAid.date,'2026-10-22');
});
test('recognizes common court wording for grant and denial of legal aid',()=>{
 assert.equal(buildJudicialProfile([event('Defiro os benefícios da justiça gratuita à parte autora.')]).legalAid.value,'deferida');
 assert.equal(buildJudicialProfile([event('Concedo, por ora, à parte autora o benefício da gratuidade da justiça.')]).legalAid.value,'deferida');
 assert.equal(buildJudicialProfile([event('Indeferida a concessão dos benefícios da Justiça Gratuita.')]).legalAid.value,'indeferida');
 assert.equal(buildJudicialProfile([event('INDEFIRO o pedido de concessão da Justiça Gratuita.')]).legalAid.value,'indeferida');
});
test('decodes HTML entities before classifying legal-aid decisions',()=>{
 assert.equal(buildJudicialProfile([event('Defiro os benefícios da Justi&ccedil;a Gratuita.')]).legalAid.value,'deferida');
});

test('recognizes pending requests that ask the plaintiff to document legal aid',()=>{
 assert.equal(buildJudicialProfile([event('Para apreciação do pedido de Justiça Gratuita, deverá a parte autora apresentar documentos de hipossuficiência.')]).legalAid.value,'pendente');
 assert.equal(buildJudicialProfile([event('A parte autora pugnando de plano a concessão dos benefícios da Justiça Gratuita.')]).legalAid.value,'pendente');
});
test('does not assign a legal-aid benefit expressly referring only to the debtor to the client',()=>{
 assert.equal(buildJudicialProfile([event('Exceto se à parte devedora igualmente tiverem sido deferidos os benefícios da justiça gratuita.')]).legalAid,null);
});
test('recognizes partial legal-aid grants separately',()=>{
 assert.equal(buildJudicialProfile([event('Defiro parcialmente o pedido de gratuidade da justiça.')]).legalAid.value,'parcial');
});

test('distinguishes a generic internal mention from a court decision and records observation coverage',()=>{
 const p=judicialProfileFromProcess({protocolo_ref:'1000001-00.2026.8.26.0100',observacoes:'O cliente perguntou sobre justiça gratuita, sem decisão informada.'});
 assert.equal(p.legalAid,null);
 assert.equal(p.evidenceCoverage.internalJgMentions,1);
});
