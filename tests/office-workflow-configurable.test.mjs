import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildWorkflowColumns,createWorkflowStageKey,DEFAULT_WORKFLOW_STAGES} from '../lib/office-workflows.mjs';
import {buildOfficeWorkflowPdf} from '../lib/office-workflow-pdf.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const bytes=pdf=>Buffer.from(pdf).toString('latin1');
const hex=text=>Buffer.from(text,'latin1').toString('hex').toUpperCase();

test('workflow columns are dynamic, ordered by configured stages and include only cards in their stage',()=>{
 const stages=[
  {id:'s1',stage_key:'analise',name:'Análise',sort_order:10},
  {id:'s2',stage_key:'triagem',name:'Triagem inicial',sort_order:20},
  {id:'s3',stage_key:'revisao',name:'Revisão',sort_order:30}
 ];
 const cards=[
  {id:'c1',stage_id:'s2',stage:'triagem',title:'Conferir documentos'},
  {id:'c2',stage_id:'s1',stage:'analise',title:'Analisar contrato'},
  {id:'c3',stage_id:'s9',stage:'legacy',title:'Sem etapa configurada'}
 ];
 const columns=buildWorkflowColumns(stages,cards);
 assert.deepEqual(columns.map(x=>x.id),['s1','s2','s3']);
 assert.deepEqual(columns.map(x=>x.items.map(c=>c.id)),[['c2'],['c1'],[]]);
 assert.equal(columns.reduce((n,x)=>n+x.items.length,0),2);
});

test('new stage keys are safe, accent-free and unique inside a flow',()=>{
 assert.equal(createWorkflowStageKey('Pré-análise jurídica'), 'pre_analise_juridica');
 assert.equal(createWorkflowStageKey('Pré-análise jurídica',['pre_analise_juridica']), 'pre_analise_juridica_2');
 assert.equal(createWorkflowStageKey('!!!'), 'etapa');
});

test('default flow offers editable initial stages without hard-coding the board renderer',()=>{
 assert.deepEqual(DEFAULT_WORKFLOW_STAGES.map(x=>x.stage_key),['entrada','triagem','producao','revisao','concluido']);
 assert.ok(DEFAULT_WORKFLOW_STAGES.every(x=>x.name&&Number.isFinite(x.sort_order)));
});

test('workflow PDF contains the selected flow, custom stages and linked client details',()=>{
 const pdf=bytes(buildOfficeWorkflowPdf(
  {name:'Fluxo de contratos',description:'Etapas de análise e revisão'},
  [{id:'s1',name:'Pré-análise',hint:'Documentos recebidos',sort_order:1},{id:'s2',name:'Aprovação do advogado',hint:'Revisão humana',sort_order:2}],
  [{id:'c1',stage_id:'s1',title:'Revisar contrato social',cliente_nome_snapshot:'Maria da Silva',assigned_to:'Davi',priority:'alta',due_on:'2026-12-15',description:'Conferir cláusulas e documentos.'},{id:'c2',stage_id:'s2',title:'Validar minuta',cliente_nome_snapshot:'João Santos',assigned_to:'Equipe jurídica',priority:'normal'}]
 ));
 assert.ok(pdf.startsWith('%PDF-1.4'));
 for(const value of ['Fluxo de contratos','Pré-análise','Aprovação do advogado','Maria da Silva','Revisar contrato social','15/12/2026'])assert.ok(pdf.includes(hex(value)),value);
 assert.match(pdf,/\/Type \/Page\b/);
 assert.match(pdf,/startxref/);
});

test('workflow database supports tenant-safe custom flows, dynamic stages and client links',()=>{
 const sql=read('supabase/migrations/20261210100000_office_workflow_configuration.sql');
 assert.match(sql,/create table if not exists public\.office_workflow_flows/);
 assert.match(sql,/create table if not exists public\.office_workflow_stages/);
 assert.match(sql,/foreign key\(cliente_operacao_id\) references public\.clientes_operacao/);
 assert.match(sql,/alter table public\.office_workflow_cards enable row level security|create policy/i);
 assert.match(sql,/grant select,insert,update,delete on public\.office_workflow_flows to authenticated/);
 assert.match(sql,/revoke all on public\.office_workflow_flows from public,anon,authenticated/);
 assert.match(sql,/get_user_empresa_id/);
 assert.match(sql,/stage_id/);
});

test('workflow board exposes flow creation, stage editing, card editing, client links and PDF export',()=>{
 const ui=read('components/office-kanban.jsx');
 assert.match(ui,/office_workflow_flows/);
 assert.match(ui,/office_workflow_stages/);
 assert.match(ui,/Novo tipo de fluxo/);
 assert.match(ui,/Editar etapa/);
 assert.match(ui,/cliente_operacao_id/);
 assert.match(ui,/buildOfficeWorkflowPdf/);
 assert.match(ui,/application\/pdf/);
 assert.match(ui,/onDragStart/);
 assert.match(ui,/fetchWorkflowCards/);
 assert.match(ui, /\.range\(offset,offset\+size-1\)/);
});

test('client Ficha 360 shows linked workflow cards and includes them in the full PDF',()=>{
 const profile=read('components/infinitum-client-profile.jsx');
 const pdf=read('lib/executive-pdf.mjs');
 assert.match(profile,/Fluxos e procedimentos/);
 assert.match(profile,/office_workflow_cards/);
 assert.match(profile,/workflowCards/);
 assert.match(pdf,/details\.workflowCards/);
 assert.match(pdf,/Fluxos e procedimentos/);
});
