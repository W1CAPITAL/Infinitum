import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CRM_THEMES,resolveTheme,contrastRatio} from '../lib/crm-themes.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Infinitum Light e Dark são selecionáveis e a opção Light é o padrão',()=>{
 assert.deepEqual(CRM_THEMES.map(x=>x.id),['infinitum','infinitum-dark']);
 assert.equal(resolveTheme('infinitum'),'infinitum');
 assert.equal(resolveTheme('infinitum-dark'),'infinitum-dark');
 assert.equal(resolveTheme('blackhole'),'infinitum-dark');
 assert.equal(resolveTheme('inexistente'),'infinitum');
 const shell=read('components/crm-shell.jsx');
 assert.match(shell,/localStorage\.getItem\('projectw1sc\.crm-theme'\)/);
 assert.match(shell,/localStorage\.setItem\('projectw1sc\.crm-theme'/);
 assert.match(shell,/selectTheme|theme-change/);
 const settings=read('app/configuracoes/page.jsx');
 assert.match(settings,/CRM_THEMES\.map/);
 assert.match(settings,/selectTheme/);
 assert.match(settings,/aria-pressed/);
 assert.match(read('app/layout.jsx'),/data-crm-mode="light"/);
});


test('paletas sólidas premium usam os mesmos fundos em CSS e preferências',()=>{
 const light=CRM_THEMES.find(t=>t.mode==='light'),dark=CRM_THEMES.find(t=>t.mode==='dark');
 assert.equal(light.page,'#f5f7fa');assert.equal(light.nav,'#161b22');assert.equal(light.surface,'#ffffff');assert.equal(light.accent,'#6f2232');
 assert.equal(dark.page,'#111418');assert.equal(dark.nav,'#161b22');assert.equal(dark.surface,'#1c222b');
 const css=read('app/infinitum-workspace-v2.css');
 assert.match(css,/--v2-canvas:var\(--ui-page\)/);
 assert.match(css,/--v2-nav:var\(--ui-nav\)/);
 const surfaces=read('app/infinitum-solid-backgrounds.css');
 assert.match(surfaces,/background-image:none!important/);
 assert.match(surfaces,/\.app-sidebar::before/);
 assert.match(surfaces,/\.app-content\[data-route\]/);
 assert.match(read('app/layout.jsx'),/import '\.\/infinitum-solid-backgrounds\.css'/);
});

test('as duas paletas têm contraste AA em texto, navegação, acento e etiquetas',()=>{
 for(const t of CRM_THEMES){
  for(const [text,bg] of [['ink','page'],['ink','surface'],['muted','page'],['navInk','nav'],['accentInk','accent'],['tintInk','tint']]){
   assert.ok(contrastRatio(t[text],t[bg])>=4.5,t.id+' '+text+' '+bg);
  }
 }
});

test('os tokens completos de cada tema chegam ao documento e os estilos cobrem as duas aparências',()=>{
 const appearance=read('lib/appearance-settings.mjs'),css=read('app/infinitum-dual-themes.css'),layout=read('app/layout.jsx');
 for(const token of ['--ui-nav','--ui-nav-ink','--ui-surface','--ui-border','--ui-accent','--ui-tint'])assert.ok(appearance.includes(token));
 assert.match(appearance,/crmMode/);
 assert.match(css,/data-crm-mode="light"/);
 assert.match(css,/data-crm-mode="dark"/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(layout,/infinitum-dual-themes\.css/);
});

test('inspiração do vídeo preserva componentes reais e nunca remonta a grade desktop',()=>{
 const layout=read('app/layout.jsx'),css=read('app/infinitum-video-motion.css');
 const board=read('components/office-kanban.jsx');
 assert.match(layout,/infinitum-video-motion\.css/);
 assert.match(css,/video-route-enter/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.doesNotMatch(css,/grid-template-columns:\s*repeat\(5/);
 assert.match(board,/office-kanban-card/);
 assert.match(board,/onDragStart/);
 assert.match(board,/onDrop/);
 assert.match(board,/STAGES\.map/);
});

test('CSS fallback tokens match the actual selected light and dark palettes before JS hydration',()=>{
 const css=read('app/infinitum-dual-themes.css');
 const tokens={page:'page',surface:'surface',ink:'ink',muted:'muted',accent:'accent','accent-ink':'accentInk',nav:'nav','nav-ink':'navInk',border:'border',tint:'tint','tint-ink':'tintInk','neutral-bg':'neutralBg','neutral-ink':'neutralInk','warning-bg':'warningBg','warning-ink':'warningInk','success-bg':'successBg','success-ink':'successInk','danger-bg':'dangerBg','danger-ink':'dangerInk'};
 for(const theme of CRM_THEMES){
  const marker='html[data-crm-theme="infinitum"][data-crm-mode="'+theme.mode+'"]{';
  const start=css.indexOf(marker);assert.ok(start>=0);
  const block=css.slice(start,css.indexOf('}',start));
  for(const [token,key] of Object.entries(tokens)){
   const actual=block.match(new RegExp('--ui-'+token+':(#(?:[0-9a-f]{6}));','i'))?.[1];
   assert.equal(actual,theme[key],theme.mode+' '+token);
  }
 }
});
