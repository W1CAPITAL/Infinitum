import {conflictLevel} from './infinitum-conflict-rating.mjs';
import {quitacaoStatus} from './infinitum-quitacao.mjs';
// Small, dependency-free vector PDF writer. Uses built-in Helvetica (WinAnsi),
// ASCII-only streams and exact byte offsets; never rasterizes the UI.
const W=595.28,H=841.89,M=42;
const ink='192536',muted='526177',accent='254C79',line='D9E2E8',soft='F0F4F8';
const cp1252={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159};
function hex(value){return Array.from(String(value??'').normalize('NFC')).map(c=>{const n=c.codePointAt(0);return (n>=32&&n<=126||n>=160&&n<=255?n:cp1252[c]??63).toString(16).padStart(2,'0').toUpperCase()}).join('')}
const rgb=color=>[0,2,4].map(i=>(parseInt(color.slice(i,i+2),16)/255).toFixed(4)).join(' ');
const num=value=>value==null||value===''||!Number.isFinite(Number(value))?'N/D':Number(value).toLocaleString('pt-BR');
const rows=v=>Array.isArray(v)?v:[];
const clean=v=>String(v??'').replace(/[\u0000-\u001F\u007F]/g,' ').replace(/\s+/g,' ').trim();
function wrap(text,max){const chunks=[];let row='';for(const word of clean(text).split(' ')){if(word.length>max){if(row){chunks.push(row);row=''}for(let i=0;i<word.length;i+=max)chunks.push(word.slice(i,i+max));continue}if(row&&row.length+word.length+1>max){chunks.push(row);row=word}else row+=(row?' ':'')+word}if(row)chunks.push(row);return chunks.length?chunks:['—']}
export function buildExecutivePdf(model,{period='Período selecionado',mode='report',generated=new Date().toISOString(),warnings=[],sections=[],daily=[]}={}){
 if(!model||typeof model.headline!=='object'||!model.headline)throw Error('Relatório ainda não disponível.');
 const title=mode==='supervision'?'Relatório de supervisão':'Relatório executivo';
 const pages=[];let ops=[],y=M;
 const text=(x,top,value,size=10,bold=false,color=ink)=>ops.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+rgb(color)+' rg 1 0 0 1 '+x.toFixed(2)+' '+(H-top-size).toFixed(2)+' Tm <'+hex(value)+'> Tj ET');
 const rect=(x,top,w,h,color)=>ops.push(rgb(color)+' rg '+x.toFixed(2)+' '+(H-top-h).toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2)+' re f');
 const rule=(top)=>rect(M,top,W-2*M,0.75,line);
 function start(){ops=[];rect(0,0,W,5,accent);text(M,26,'INFINITUM  /  W1 CAPITAL',10,true,accent);text(M,43,title,20,true);rule(76);y=93}
 function end(){rule(H-48);text(M,H-39,'Uso interno • Dados restritos',9,false,muted);text(W-M-38,H-39,String(pages.length+1).padStart(2,'0'),9,true,muted);pages.push(ops.join('\n'))}
 function ensure(height){if(y+height>H-66){end();start()}}
 function heading(label){ensure(46);text(M,y,label,14,true,accent);y+=24;rule(y);y+=10}
 function paragraph(value,size=10,color=muted){for(const t of wrap(value,Math.floor((W-2*M)/(size*.59)))){ensure(size+6);text(M,y,t,size,false,color);y+=size+5}y+=5}
 function kv(label,value){const lines=wrap(label,65);ensure(Math.max(26,lines.length*14+8));for(let i=0;i<lines.length;i++)text(M+3,y+i*14,lines[i],10,false,muted);text(W-M-104,y,num(value),11,true);y+=Math.max(25,lines.length*14+8);rule(y-4)}
 function row(label,value){const lines=wrap(label,70);ensure(lines.length*14+8);lines.forEach((t,i)=>text(M+3,y+i*14,t,10,false,ink));text(W-M-104,y,num(value),10,true);y+=lines.length*14+8;rule(y-3)}
 const h=model.headline;
 start();
 rect(M,y,W-2*M,120,'202936');text(M+18,y+16,'INFINITUM · INTELIGÊNCIA OPERACIONAL',10,true,'B7CADD');
 text(M+18,y+40,'Desempenho e carteira',23,true,'FFFFFF');text(M+18,y+76,'Processos disponíveis: '+num(h.total),15,true,'FFFFFF');y+=135;
 paragraph('Período: '+period+'  |  Emissão: '+new Date(generated).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}));
 paragraph('Escopo da carteira: '+(model.scope?.carteira||'não informado')+' | Atendimentos: '+(model.scope?.historico||'não informado')+' | Atividades: '+(model.scope?.atividades||'não informado')+'. N/D = indicador indisponível. Carteira atual e trabalho no período são medidas distintas.');
 for(const warning of rows(warnings))paragraph('Fonte parcial: '+clean(warning));
 heading('Carteira atual');
 const metrics=[['Processos',h.total],['Ativos',h.ativos],['Encerrados',h.encerrados],['Retornos vencidos',h.vencidos]];
 for(let i=0;i<metrics.length;i+=2){ensure(70);for(let j=0;j<2;j++){const x=M+j*(W-2*M+12)/2;const w=(W-2*M-12)/2;rect(x,y,w,59,soft);text(x+12,y+8,metrics[i+j][0],10,false,muted);text(x+12,y+26,num(metrics[i+j][1]),21,true)}y+=70}
 kv('Novidades na carteira',h.novidades);kv('Sem retorno registrado',h.semRetorno);kv('Cumprimentos ativos indicados',h.cumprimentos);kv('Baixas indicadas no tribunal',h.baixas);kv('Encerrados sem classificação judicial',h.semClassificacaoJudicial);
 heading('Produtividade e atividades');
 if(model.scope?.trabalho==='restrito')paragraph('Investigações internas e auditorias reservadas: acesso restrito à supervisão. Os indicadores operacionais da empresa permanecem disponíveis.');
 kv('Atendimentos registrados no período',h.atendimentos);kv('Processos atendidos no período',h.processosAtendidos);kv('Encerramentos manuais auditados',h.encerramentosEventos);kv('Processos encerrados manualmente',h.encerramentosProcessos);kv('Registros de trabalho interno no período',h.atividades);kv('Atividades cadastradas no período',h.atividadesPeriodo);kv('Atividades registradas no histórico',h.atividadesHistorico);
 if(model.source?.atendimentosSeparados===false)paragraph('Histórico legado: a contagem pode incluir encerramentos manuais.');
 if(mode==='supervision')kv('Edições auditadas',h.edicoes);
 function dailyChart(label,items,dayKey,valueKey,color){
  for(let offset=0;offset<items.length;offset+=31){
   const chunk=items.slice(offset,offset+31),valid=chunk.filter(d=>d[valueKey]!=null&&Number.isFinite(Number(d[valueKey])));
   ensure(152);heading(label);
   if(!valid.length){paragraph('Série indisponível nesta consulta.');continue}
   const chartTop=y+16,chartH=72,chartWidth=W-2*M-14,step=chartWidth/Math.max(1,chunk.length);
   const max=Math.max(1,...valid.map(d=>Number(d[valueKey])));
   rect(M,chartTop,chartWidth,chartH,soft);
   chunk.forEach((d,i)=>{
    const v=d[valueKey],available=v!=null&&Number.isFinite(Number(v)),x=M+i*step;
    if(available&&Number(v)>0){const barH=chartH*Math.max(0,Number(v))/max;rect(x+step*.23,chartTop+chartH-barH,Math.max(1,step*.54),barH,color)}
    text(x+1,chartTop-11,available?num(v):'N/D',Math.min(8,step/2.6),true,ink);
    const date=clean(d[dayKey]);text(x+1,chartTop+chartH+3,date.slice(8,10),Math.min(8,step/2.2),false,muted);
   });
   y=chartTop+chartH+18;
   paragraph('Dias do período · '+clean(chunk[0][dayKey]).split('-').reverse().join('/')+' a '+clean(chunk[chunk.length-1][dayKey]).split('-').reverse().join('/')+'. Valores indisponíveis: N/D.',8);
  }
 }
 if(rows(model.timeline).length)dailyChart('Atendimentos por dia',model.timeline,'day','count',accent);
 if(rows(daily).length)dailyChart('Encerramentos manuais por dia',daily,'ymd','encerramentos','168D82');
 for(const section of rows(sections)){
  heading(section.title);paragraph(section.subtitle||'');for(const m of rows(section.metrics))kv(m.label,m.value);
  for(const table of [section,section.secondary].filter(Boolean)){if(rows(table.rows).length){paragraph(rows(table.columns).join(' | '),9,ink);for(const r of table.rows)paragraph(r.map(v=>typeof v==='number'?num(v):v==null?'N/D':clean(v)).join(' | '),10,ink)}}
  paragraph(section.note||'');
 }
 for(const [label,list] of [['Situação dos processos',model.statuses],['Tribunais',model.tribunals]]){if(rows(list).length){heading(label);for(const item of list)row(item.label,item.count)}}
 if(model.analysis){heading('Auditorias e trabalho analítico');const a=model.analysis;for(const [label,key] of [['Registros analíticos','totalRegistros'],['Processos analisados','processosAnalisados'],['Processos com trabalho','processosComTrabalho'],['Trabalho interno no período','atendidosInternamenteNoPeriodo'],['Auditoria sistêmica','auditoriaSistemica'],['Auditoria documental','auditoriaDocumental'],['Triagem de réplica e provas','triagemReplicaProvas'],['Dossiês','dossiesIndividuais'],['Investigações','investigacoesExternas'],['Projetos','projetos'],['Tarefas concluídas · histórico','tarefasConcluidas'],['Tarefas concluídas · período','tarefasConcluidasPeriodo'],['Contatos declarados · período','contatosDeclaradosPeriodo']])kv(label,a[key]);for(const item of rows(a.tarefasPorPessoa))paragraph(item.nome+' — Histórico: '+num(item.total)+' | Período: '+num(item.periodo))}
 heading('Produtividade por colaborador');
 if(!rows(model.team).length)paragraph(model.scope?.equipe==='restrita'?'Detalhamento de colaboradores restrito a Supervisor/Superadmin.':'Detalhamento de colaboradores indisponível nesta consulta.');
 for(const person of rows(model.team)){
  const name=wrap(person.nome||'Responsável não identificado',58);ensure(94+name.length*15);
  rect(M,y,W-2*M,2,line);y+=8;for(const l of name){text(M,y,l,12,true);y+=16}
  if(person.cargo)paragraph(person.cargo,9);
  const a=person.atividades||{},c=person.carteira||{},t=person.atendimentos||{},w=person.trabalho||{};
  paragraph('Carteira: '+num(c.total)+' | Ativos: '+num(c.ativos)+' | Encerrados: '+num(c.encerrados),10,ink);
  paragraph('Atendimentos: '+num(t.eventos)+' | Processos atendidos: '+num(t.processos)+' | Edições: '+num(person.edicoes?.eventos),10,ink);
  paragraph('Atividades no período: '+num(a.registros)+' | Histórico: '+num(a.registrosTotal)+' | Registros de trabalho: '+num(w.registros),10,ink);
  paragraph('Encerramentos manuais: '+num(person.encerramentos?.processos)+' | Edições de processos: '+num(person.edicoes?.processos),10,ink);
  for(const category of rows(a.categorias))paragraph('Atividade: '+clean(category.categoria)+' — '+num(category.registros),9);
  for(const event of rows(a.recentes))paragraph([event.data,event.titulo,event.protocolo,event.detalhe].filter(Boolean).join(' · '),9);
  for(const category of rows(w.categorias))paragraph(clean(category.categoria)+': '+num(category.registros),9);
  for(const event of rows(w.entregasRecentes)){paragraph([event.data,event.titulo,event.detalhe].filter(Boolean).join(' · '),9)}
  y+=5;
 }
 heading('Fonte e metodologia');
 paragraph('Dados do Supabase compartilhado, consultados sob as permissões do usuário. Atividades, contatos declarados, atendimentos e processos distintos não devem ser somados como se fossem a mesma medida.');
 if(model.source?.consultadoEm)paragraph('Última consulta: '+clean(model.source.consultadoEm));
 end();
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
 const kids=[];for(const stream of pages){const pageId=objects.length+1,streamId=pageId+1;kids.push(pageId+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+streamId+' 0 R >>');objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')}
 objects[1]='<< /Type /Pages /Count '+pages.length+' /Kids ['+kids.join(' ')+'] >>';
 let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}

export function buildCommercialPdf(model,{period='Todos os anos',generated=new Date().toISOString(),warnings=[]}={}){
 if(!model||!Array.isArray(model.products))throw Error('Dados comerciais indisponíveis.');
 const pages=[];let ops=[],y=0;
 const txt=(x,t,v,size=10,bold=false,color=ink)=>ops.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+rgb(color)+' rg 1 0 0 1 '+x.toFixed(2)+' '+(H-t-size).toFixed(2)+' Tm <'+hex(v)+'> Tj ET');
 const box=(x,t,w,h,c)=>ops.push(rgb(c)+' rg '+x.toFixed(2)+' '+(H-t-h).toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2)+' re f');
 const cash=v=>v==null?'N/D':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 function start(){ops=[];box(0,0,W,5,'7B2745');txt(M,26,'INFINITUM / W1 CAPITAL',10,true,'7B2745');txt(M,43,'Relatório comercial',22,true);box(M,78,W-2*M,1,line);y=94}
 function end(){box(M,H-48,W-2*M,1,line);txt(M,H-39,'Uso interno • Informações comerciais',9,false,muted);txt(W-M-30,H-39,String(pages.length+1).padStart(2,'0'),9,true,muted);pages.push(ops.join('\n'))}
 function ensure(h){if(y+h>H-64){end();start()}}
 function para(v,size=10){for(const t of wrap(v,Math.floor((W-2*M)/(size*.59)))){ensure(size+6);txt(M,y,t,size,false,muted);y+=size+5}y+=5}
 function heading(v){ensure(42);txt(M,y,v,14,true,'7B2745');y+=24}
 function metric(l,v){ensure(24);txt(M,y,l,10,false,muted);txt(M+280,y,v,11,true);y+=24}
 function table(title,items){heading(title);for(const row of rows(items)){const lines=wrap(row.label,28);ensure(Math.max(29,lines.length*11+8));lines.forEach((l,i)=>txt(M,y+i*11,l,9,true));txt(M+154,y,String(row.count),9);txt(M+190,y,cash(row.gross),9);txt(M+304,y,cash(row.net),9);txt(M+414,y,cash(row.historical),9);y+=Math.max(29,lines.length*11+8);box(M,y-5,W-2*M,.6,line)}}
 function group(title,items){heading(title);para('Produto / grupo | Quantidade | Inicial / bruto | Final registrado',9);for(const r of rows(items)){const lines=wrap(r.label,24);ensure(Math.max(25,lines.length*11+8));lines.forEach((l,i)=>txt(M,y+i*11,l,9,true));txt(M+138,y,String(r.count),9);txt(M+180,y,cash(r.initialRecorded??r.gross),9);txt(M+340,y,cash(r.finalRecorded??r.net??r.historical),9);y+=Math.max(25,lines.length*11+8);box(M,y-5,W-2*M,.6,line)}}
 start();para('Período: '+period+' | Emitido em '+new Date(generated).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}));
 para('Vendas históricas são lançamentos informados, não comprovantes de pagamento. Bruto, líquido e valor histórico são medidas diferentes e não são somados entre si. N/D = valor não informado.');
 for(const w of rows(warnings))para('Fonte parcial: '+w);
 heading('Resumo');metric('Lançamentos de venda',num(model.count));metric('Clientes com vendas',num(model.clientCount));metric('Inicial / bruto',cash(model.initialRecorded??model.gross));metric('Final registrado',cash(model.finalRecorded??model.net));metric('Seguros recebidos pelos clientes',cash(model.insurance?.received));metric('Vendas sem data',num(model.undated));metric('Negócios operacionais',num(model.deals));metric('Contas operacionais',num(model.receivables));metric('Recebimentos registrados',cash(model.received));metric('Contas em aberto registradas',cash(model.pending));
 heading('Ocorrências financeiras');for(const [label,entry] of [['Chargebacks',model.chargeback],['Cashbacks',model.cashback],['Distratos / cancelamentos',model.distrato],['Estornos',model.estorno]]){if(!entry)continue;metric(label+' registrados',num(entry.count));metric(label+' — valor informado',cash(entry.amount));if(label==='Chargebacks'){metric('Reversões informadas',cash(entry.reversed));metric('Sem reversão registrada',cash(entry.withoutReversal));}}
 para('A falta de reversão registrada não comprova perda definitiva. Cashback, estorno e distrato são ocorrências distintas. Ausência de registros não demonstra ausência de operações.');
 for(const e of rows(model.occurrenceRows))para([e.tipo,e.cliente,e.data_evento,cash(e.valor),e.revertido===true?'Reversão registrada':e.revertido===false?'Não revertido':'Reversão não informada',e.origem].filter(Boolean).join(' | '),9);
 heading('Situação de pagamento na origem');metric('Registros na coluna LAUDO PAGO',num(model.legacyPaidHeader));metric('Registros jurídicos — pago informado',num(model.paymentStatuses?.paid));metric('Registros jurídicos — pagamento parcial',num(model.paymentStatuses?.partial));
 para('São registros de fontes distintas, não contagens de pagamentos únicos ou conciliação bancária.');
 group('Vendas por produto',model.products);group('Vendas por consultor',model.consultants);group('Evolução mensal',model.months);end();
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];const kids=[];
 for(const stream of pages){const id=objects.length+1;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')}
 objects[1]='<< /Type /Pages /Count '+pages.length+' /Kids ['+kids.join(' ')+'] >>';let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return new TextEncoder().encode(pdf);
}

export function buildClientStatementPdf(client,details={}, {generated=new Date().toISOString()}={}){
 if(!client?.cliente)throw Error('Ficha não disponível.');
 const pages=[];let ops=[],y=0;
 const text=(x,t,v,size=10,bold=false,color=ink)=>ops.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+rgb(color)+' rg 1 0 0 1 '+x.toFixed(2)+' '+(H-t-size).toFixed(2)+' Tm <'+hex(v)+'> Tj ET');
 const rect=(x,t,w,h,c)=>ops.push(rgb(c)+' rg '+x.toFixed(2)+' '+(H-t-h).toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2)+' re f');
 function start(){ops=[];rect(0,0,W,5,'7B2745');text(M,26,'INFINITUM / W1 CAPITAL',10,true,'7B2745');text(M,43,'Extrato completo do cliente',21,true);rect(M,78,W-2*M,1,line);y=94}
 function end(){rect(M,H-48,W-2*M,1,line);text(M,H-39,'Uso interno • Dados pessoais e processuais',9,false,muted);text(W-M-24,H-39,String(pages.length+1).padStart(2,'0'),9,true,muted);pages.push(ops.join('\n'))}
 function ensure(h){if(y+h>H-64){end();start()}}
 function para(v,size=10,color=ink){for(const l of wrap(v,Math.floor((W-2*M)/(size*.59)))){ensure(size+6);text(M,y,l,size,false,color);y+=size+5}y+=3}
 function section(v){ensure(45);text(M,y,v,14,true,'7B2745');y+=23;rect(M,y,W-2*M,1,line);y+=10}
 function field(label,v){if(v!=null&&v!==''&&typeof v!=='object')para(label+': '+String(v),10)}
 function record(title,items){ensure(42);for(const l of wrap(title,75)){ensure(19);text(M,y,l,10,true);y+=16}for(const [k,v] of items)field(k,v);rect(M,y,W-2*M,.6,line);y+=9}
 const cash=v=>v==null||v===''||!Number.isFinite(Number(v))?'Não informado':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const date=v=>v&&/^\d{4}-\d{2}-\d{2}/.test(String(v))?String(v).slice(0,10).split('-').reverse().join('/'):v;
 const unique=v=>[...new Set(v.filter(Boolean))].join(' | ');
 const safeHistory={data:'Data',consultor:'Consultor',produto:'Produto',produtos:'Produtos',bruto:'Valor bruto',liquido:'Valor líquido',valor:'Valor histórico',forma:'Forma de pagamento',origem:'Origem',situacao_na_planilha:'Situação na planilha',compras:'Compras',ultima_compra:'Última compra',consultores:'Consultores'};
 start();para('Emitido em '+new Date(generated).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}),9,muted);
 section('Identificação');record(client.cliente,[['Bancos associados',unique(rows(client.bancos).length?rows(client.bancos):[client.banco])],['Nomes de origem',unique(rows(client.aliasNames))],['CPF nos processos',unique(rows(client.processos).map(p=>p.cpf))],['Telefone',unique([...rows(client.processos).map(p=>p.telefone),...rows(client.complementos).map(s=>s.telefone)])],['E-mail',unique(rows(client.processos).map(p=>p.email))],['Produtos identificados',unique(rows(client.produtos))]]);
 for(const e of rows(client.identityEvidence))field('Vínculo de origem — '+e.alias,e.evidencia);
 if(client.identityReview||rows(client.processos).some(p=>['nome_exato','nome_normalizado','divergente'].includes(p.vinculo)))para('Vínculos por nome e anotação de origem: validação documental não registrada.',9,muted);
 section('Nível de conflituosidade no atendimento');
  const conflictRows=rows(details.conflictHistory);
  const currentConflict=conflictRows[0]||null;
  if(!currentConflict)para('Não há avaliação de conflituosidade registrada.');
  else if(currentConflict.score==null)record('Classificação removida',[['Data',date(currentConflict.created_at)],['Responsável',currentConflict.assessed_by_name],['Motivo',currentConflict.note]]);
  else{
   const level=conflictLevel(currentConflict.score);
   if(level){ensure(22);rect(M,y+4,8,8,level.color);text(M+14,y,'Classificação atual: '+currentConflict.score+'% · '+level.label,10,true);y+=18}
   record('Avaliação atual',[['Percentual',currentConflict.score+'%'],['Faixa',level?.label],['Orientação',level?.tooltip],['Motivo objetivo',currentConflict.note],['Responsável',currentConflict.assessed_by_name],['Data',date(currentConflict.created_at)]]);
  }
  for(const assessment of conflictRows.slice(1,21)){
   const level=assessment.score==null?null:conflictLevel(assessment.score);
   record(assessment.score==null?'Avaliação removida':'Avaliação anterior',[['Percentual',assessment.score==null?null:assessment.score+'%'],['Faixa',level?.label],['Motivo',assessment.note],['Responsável',assessment.assessed_by_name],['Data',date(assessment.created_at)]]);
  }
  para('Classificação interna e contextual do atendimento, baseada em fatos registrados. Não constitui atributo permanente do cliente nem conclusão judicial.',9,muted);
  section('Vendas e produtos');if(!rows(client.vendas).length)para('Nenhuma venda histórica associada.');
 for(const s of rows(client.vendas)){const inicial=s.valor_inicial_origem??s.valor_bruto_informado,final=s.valor_final_origem??s.valor_liquido_informado??s.valor_historico_informado??s.valor_bruto_informado;record(s.produto||'Serviço sem categoria',[['Cliente na origem',s.cliente],['Data',date(s.data_origem)],['Consultor',s.consultor],['Valor inicial / bruto',inicial==null?null:cash(inicial)],['Valor final registrado',final==null?null:cash(final)],['Forma de pagamento',s.forma_pagamento_informada],['Origem',s.aba_origem],['Registro de pagamento',s.pagamento_origem?'LAUDO PAGO (controle de origem)':null]])}
 para('Cada lançamento é contabilizado uma vez; situações de pagamento constam no controle financeiro.',9,muted);
 section('Quitação e acompanhamento');
  const quitacaoRows=rows(client.quitacao);
  if(!quitacaoRows.length)para('Nenhum registro de quitação ou acompanhamento associado a esta ficha.');
  for(const q of quitacaoRows){
   const status=quitacaoStatus(q);
   record(({kawan_tracking:'Acompanhamento KAWAN',legacy_tracking:'Acompanhamento histórico 2024',sales_quit:'Registro de venda / quitação',quitados:'Registro na aba Quitados',irreversivel:'Acompanhamento de apreensão'})[q.record_type]||'Registro de quitação',[
    ['Situação interpretada',status.label],['Status original',q.status_detalhe||q.status_operacional],['Status de pagamento informado',q.status_pagamento],
    ['Data da venda',date(q.data_venda)],['Data de quitação informada',date(q.data_quitacao)],
    ['Valor da venda',cash(q.valor_venda)],['Valor homologado',cash(q.valor_homologacao)],
    ['Valor final',cash(q.valor_final)],['Saldo devedor',cash(q.valor_devedor)],
    ['Valor estimado',cash(q.valor_estimado)],['Valor atual',cash(q.valor_atual)],
    ['Valor real',cash(q.valor_real)],['Financeira',q.financeira],['Consultor',q.consultor],
    ['Homologação',q.homologacao],['Último contato',date(q.ultimo_contato)],
    ['Próximo retorno',date(q.proximo_retorno)],['Tempo de espera',q.tempo_espera],
    ['Atraso',q.atraso],['Forma de pagamento',q.forma_pagamento],['Desconto',q.desconto],
    ['Negociador / assessoria',q.negociador],['Observações',q.observacoes],
    ['Fonte',q.source_file+' · '+q.source_sheet+' · linha '+q.source_row],['Vínculo',q.vinculo]
   ]);
  }
  para('Status quitado informado é uma declaração constante da planilha de origem e não representa conciliação bancária ou comprovante de recebimento.',9,muted);
  section('Fluxos e procedimentos');
  const workflowRows=rows(details.workflowCards);
  if(!workflowRows.length)para('Nenhum cartão de fluxo foi vinculado explicitamente a esta ficha.');
  for(const card of workflowRows)record(card.title||'Cartão de procedimento',[
   ['Fluxo',card.flow_name],['Etapa atual',card.stage_name||card.stage],
   ['Responsável',card.assigned_to],['Tipo',card.card_type],['Prioridade',card.priority],
   ['Prazo',date(card.due_on)],['Descrição',card.description],['Atualizado em',date(card.updated_at)]
  ]);
  para('Os cartões exibidos são os registros explicitamente vinculados ao cadastro do cliente. A ausência de cartões não significa ausência de procedimentos no escritório.',9,muted);
  section('Pagamentos e ocorrências');if(!rows(client.situacoes).length&&!rows(client.ocorrencias).length)para('Nenhuma ocorrência ou situação histórica de pagamento associada.');
 for(const s of rows(client.situacoes))record(s.situacao||'Situação histórica',[['Data',date(s.data)],['Consultor',s.consultor],['Origem',s.aba_origem]]);
 for(const e of rows(client.ocorrencias))record(String(e.tipo||'Ocorrência').toUpperCase(),[['Cliente na origem',e.cliente],['Valor',cash(e.valor)],['Data',date(e.data_evento)],['Produto',e.produto],['Consultor',e.consultor],['Forma',e.forma],['Reversão',e.revertido===true?'Sim':e.revertido===false?'Não':'Não informada'],['Origem',e.origem],['Observação',e.observacao]]);
 section('Processos judiciais');if(!rows(client.processos).length)para('Nenhum processo associado.');
 for(const p of rows(client.processos)){
  const d=rows(details.processDetails).find(x=>String(x.id)===String(p.id))||p;
  record(p.protocolo_ref||'Processo sem CNJ',[['Cliente no cadastro',p.cliente],['Vínculo',p.vinculo],['Tribunal',d.tribunal],['Órgão julgador',d.orgao_julgador],['Classe',d.classe_acao],['Parte contrária',d.parte_passiva],['Advogado',d.advogado],['Status',d.status_interno],['Andamento',d.status],['Distribuição',date(d.data_distribuicao)],['Última movimentação',date(d.ultima_movimentacao)],['Último retorno',date(d.ultimo_retorno)],['Próximo retorno',date(d.proximo_retorno)],['Prazo judicial cadastrado',date(d.proximo_prazo)],['Atendido por',d.atendido_por],['Resumo DataJud',d.datajud_ultimo_nome],['Última publicação DJEN',date(d.djen_ultima_data)],['Resumo DJEN',d.djen_ultimo_resumo],['Link DJEN',d.djen_ultimo_link],['Observações',d.observacoes]]);
  for(const scan of rows(details.scans).filter(x=>String(x.processo_id)===String(p.id))){
   record('Última leitura Hermes',[
     ['Estado',scan.state],['Tentativa',date(scan.attempted_at)],['Leitura salva',date(scan.checked_at)],
     ['DataJud',scan.datajud_ok===true?'Confirmado':scan.datajud_ok===false?'Sem confirmação':'Pendente'],
     ['DJEN',scan.djen_ok===true?'Confirmado':scan.djen_ok===false?'Sem confirmação':'Pendente'],
     ['Último movimento DataJud',date(scan.last_datajud_movement_at)],['Última publicação DJEN',date(scan.last_djen_publication_at)],
     ['Último movimento do tribunal',date(scan.last_court_movement_at)],
     ['Indexação DataJud',date(scan.datajud_indexed_at)],['Atualização DataJud',date(scan.datajud_updated_at)],
     ['Conector do tribunal',scan.tribunal_api_ok===true?(scan.tribunal_api_source||'Confirmado'):scan.tribunal_api_ok===false?'Sem confirmação':'Pendente'],
     ['Verificação do conector',date(scan.tribunal_api_checked_at)],
     ['Erros por fonte',scan.source_errors?JSON.stringify(scan.source_errors).slice(0,1200):null]
    ]);
    field('Hermes consultado em',scan.checked_at);
   for(const [k,label] of [['legalAid','Justiça gratuita'],['verdict','Sentença'],['enforcement','Cumprimento'],['courtCosts','Custas'],['attorneyFees','Honorários']]){const a=scan.findings?.[k];if(a&&typeof a==='object')record(label,[['Classificação',a.value||a.status],['Data',date(a.date)],['Fonte',a.source],['Trecho',a.excerpt||a.text],['Link',a.url]])}
   for(const e of rows(scan.events))record('Movimentação registrada',[['Data',date(e.date||e.at)],['Fonte',e.source],['Descrição',e.text||e.description||e.title],['Link',e.url||e.link]]);
  }
  for(const h of rows(details.hearings).filter(x=>String(x.processo_id)===String(p.id)))record('Audiência',[['Data',date(h.data_evento)],['Hora',h.hora_local],['Tipo',h.tipo],['Modalidade',h.modalidade],['Situação',h.situacao],['Advogado',h.advogado],['Fonte',h.fonte],['Evidência',h.evidencia]]);
 }
 section('Atendimentos e atividades');if(!rows(details.attendances).length&&!rows(details.auditAttendance).length)para('Nenhum atendimento retornado pelas fontes disponíveis.');
 for(const a of rows(details.attendances))record(a.titulo||'Atendimento',[['CNJ',a.protocolo_ref],['Data',date(a.data_realizacao||a.created_at)],['Categoria',a.categoria],['Contato confirmado',a.contato_cliente_confirmado===true?'Sim':a.contato_cliente_confirmado===false?'Não':'Não informado'],['Descrição',a.descricao],['Origem',a.origem]]);
 for(const a of rows(details.auditAttendance))record(a.action||'Registro de atendimento',[['CNJ',a.protocolo_ref],['Data',date(a.created_at)],['Responsável',a.user_nome],['Descrição',a.detalhes?.descricao||a.detalhes?.titulo||a.detalhes?.resumo],['Origem','Auditoria do CRM']]);
 section('Controle administrativo, laudos, cobranças e seguros');
 for(const s of rows(client.complementos))record(({administrativo:'Controle administrativo',seguro:'Seguro / reembolso',cobranca:'Cobrança jurídica',laudo:'Laudo'})[s.tipo]||s.tipo,[['Cliente na origem',s.cliente],['Banco',s.banco],['Data',date(s.data)],['Situação',s.status],['Valor',s.valor==null?null:cash(s.valor)],['Protocolo',s.protocolo],['Detalhes',s.detalhe],['Consultor',s.consultor],['Fonte',s.aba_origem]]);
 section('Financeiro operacional e valores judiciais');
 if(!rows(client.negocios).length&&!rows(client.receber).length&&!rows(details.courtValues).length)para('Nenhum registro operacional retornado.');
 for(const n of rows(client.negocios))record(n.servico_nome||'Negócio',[['Situação',n.status],['Valor total',cash(n.valor_total)],['Entrada',cash(n.valor_entrada)],['Responsável',n.responsavel],['CNJ',n.protocolo_cnj],['Observações',n.observacao]]);
 for(const r of rows(client.receber))record(r.descricao||'Conta a receber',[['Valor',cash(r.valor)],['Vencimento',date(r.vencimento)],['Situação',r.status],['Pagamento informado',date(r.pago_em)],['Forma',r.forma_pagamento],['Observações',r.observacao]]);
 for(const v of rows(details.courtValues))record(v.categoria||'Valor judicial',[['CNJ',v.protocolo_ref],['Valor',cash(v.valor)],['Situação',v.situacao],['Fonte',v.fonte]]);
 section('Histórico das fontes');if(!rows(details.history).length)para('Nenhum registro histórico adicional retornado.');
 for(const h of rows(details.history)){const orig=h.registro_origem||{};record(h.aba_origem||'Registro histórico',Object.entries(safeHistory).map(([k,label])=>[label,['bruto','liquido','valor'].includes(k)&&orig[k]!=null?cash(orig[k]):orig[k]]))}
 section('Cobertura e ressalvas');para('Extrato dos registros disponíveis na sessão e na empresa autorizada. Dados históricos, interpretações do Hermes e situações financeiras declaradas devem ser conferidos nas fontes. Não inclui senhas, chaves ou credenciais.');
 for(const w of rows(details.warnings))para('Fonte indisponível ou incompleta: '+w,9,'7B2745');
 end();
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];const kids=[];
 for(const stream of pages){const id=objects.length+1;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')}
 objects[1]='<< /Type /Pages /Count '+pages.length+' /Kids ['+kids.join(' ')+'] >>';let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return new TextEncoder().encode(pdf);
}
