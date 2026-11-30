import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('rotas financeiras anteriores não aparecem no painel do escritório jurídico',()=>{
 const config=read('next.config.mjs');
 for(const p of ['/report','/finalizados','/minhas-atividades'])assert.ok(config.includes("source:'"+p+"'"),p);
 assert.doesNotMatch(config,/source:'\/tarefas'/);
 const nav=read('lib/crm-navigation.mjs');
 for(const label of ['Painel jurídico','Processos','Tarefas','Atividades','Encerrados','Peças e petições','WhatsApp','Mini Agentes'])assert.match(nav,new RegExp(label));
 assert.doesNotMatch(nav,/Quitações|Finalizados|Instituições/);
});
test('guia não declara como configurados provedores que dependem de chaves',()=>{
 const guide=read('docs/ESCRITORIO-JURIDICO.md');
 for(const t of ['LEGAL_AI_API_KEY','WHATSAPP_APP_SECRET','TURNSTILE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','RLS','consentimento'])assert.ok(guide.includes(t),t);
});

test('legacy aliases lead to the current legal workspaces, not the old finance screens',async()=>{
 const {default:config}=await import('../next.config.mjs');
 const redirects=new Map((await config.redirects()).map(r=>[r.source,r.destination]));
 assert.equal(redirects.has('/tarefas'),false);
 assert.equal(redirects.get('/report'),'/relatorios');
 assert.equal(redirects.get('/finalizados'),'/encerrados');
 assert.equal(redirects.get('/minhas-atividades'),'/atividades');
});
