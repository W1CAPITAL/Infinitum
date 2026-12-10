const W=595.28,H=841.89,M=42;
const ink='202936',muted='657181',accent='7B2745',line='E4DDE0',soft='F8F4F5',white='FFFFFF';
const cp1252={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,'—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159};
const hex=value=>Array.from(String(value??'').normalize('NFC')).map(c=>{const n=c.codePointAt(0);return (n>=32&&n<=126||n>=160&&n<=255?n:cp1252[c]??63).toString(16).padStart(2,'0').toUpperCase()}).join('');
const rgb=color=>[0,2,4].map(i=>(parseInt(color.slice(i,i+2),16)/255).toFixed(4)).join(' ');
const clean=value=>String(value??'').replace(/[\u0000-\u001F\u007F]/g,' ').replace(/\s+/g,' ').trim();
const rows=value=>Array.isArray(value)?value:[];
const date=value=>{if(!value)return 'Não informado';const s=String(value).slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('/'):s};
function wrap(value,max){const out=[];let line='';for(const word of clean(value).split(' ')){if(word.length>max){if(line){out.push(line);line=''}for(let i=0;i<word.length;i+=max)out.push(word.slice(i,i+max));continue}if(line&&line.length+word.length+1>max){out.push(line);line=word}else line+=(line?' ':'')+word}if(line)out.push(line);return out.length?out:['—']}
export function buildOfficeWorkflowPdf(flow={},stages=[],cards=[],{generated=new Date().toISOString()}={}){
 const ordered=[...rows(stages)].sort((a,b)=>Number(a.sort_order||0)-Number(b.sort_order||0));
 const records=rows(cards),pages=[];let ops=[],y=M;
 const text=(x,top,value,size=10,bold=false,color=ink)=>ops.push('BT /'+(bold?'F2':'F1')+' '+size+' Tf '+rgb(color)+' rg 1 0 0 1 '+x.toFixed(2)+' '+(H-top-size).toFixed(2)+' Tm <'+hex(value)+'> Tj ET');
 const rect=(x,top,w,h,color)=>ops.push(rgb(color)+' rg '+x.toFixed(2)+' '+(H-top-h).toFixed(2)+' '+w.toFixed(2)+' '+h.toFixed(2)+' re f');
 const rule=top=>rect(M,top,W-2*M,.7,line);
 function start(){ops=[];rect(0,0,W,6,accent);text(M,25,'INFINITUM  /  W1 CAPITAL',9,true,accent);text(M,44,'Fluxos e procedimentos',19,true);rule(78);y=94}
 function end(){rule(H-47);text(M,H-37,'Uso interno · Registros operacionais',8,false,muted);text(W-M-28,H-37,String(pages.length+1).padStart(2,'0'),8,true,muted);pages.push(ops.join('\n'))}
 function ensure(height){if(y+height>H-62){end();start()}}
 function paragraph(value,size=9,color=muted){for(const line of wrap(value,Math.floor((W-2*M)/(size*.58)))){ensure(size+6);text(M,y,line,size,false,color);y+=size+4}y+=3}
 function heading(value,count){ensure(42);text(M,y,value,13,true,accent);text(W-M-42,y,String(count),11,true,muted);y+=21;rule(y);y+=9}
 start();
 text(M,y,clean(flow.name||'Fluxo sem título'),22,true);y+=31;
 if(flow.description)paragraph(flow.description,10);
 paragraph('Emitido em '+new Date(generated).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})+' · '+records.length+' cartão(ões) · '+ordered.length+' etapa(s).',9);
 const summaryW=(W-2*M-18)/3;
 [['Cartões',records.length],['Etapas',ordered.length],['Concluídos',records.filter(c=>ordered.find(s=>String(s.id)===String(c.stage_id))?.is_terminal).length]].forEach(([label,value],i)=>{const x=M+i*(summaryW+9);rect(x,y,summaryW,48,soft);text(x+10,y+8,label,8,false,muted);text(x+10,y+22,String(value),17,true,ink)});
 y+=61;
 for(const stage of ordered){
  const items=records.filter(c=>c.stage_id!=null?String(c.stage_id)===String(stage.id):String(c.stage)===String(stage.stage_key||''));
  heading(stage.name||'Etapa',items.length);
  if(stage.hint)paragraph(stage.hint,8);
  if(!items.length){paragraph('Nenhum cartão nesta etapa.',9);continue}
  for(const card of items){
   const details=[
    ['Cliente',card.cliente_nome_snapshot||card.cliente?.cliente||'Não vinculado'],
    ['Responsável',card.assigned_to||'Não definido'],
    ['Prioridade',card.priority||'normal'],
    ['Tipo',card.card_type||'tarefa'],
    ['Prazo',date(card.due_on)]
   ];
   const description=card.description?wrap(card.description,88):[];
   const titleLines=wrap(card.title||'Card sem título',82);
   const height=16+titleLines.length*14+details.length*12+description.length*12+18;
   ensure(height);
   rect(M,y,W-2*M,height-6,soft);
   let top=y+8;
   titleLines.forEach(line=>{text(M+10,top,line,10,true,ink);top+=14});
   for(let i=0;i<details.length;i+=2){
    const left=details[i],right=details[i+1];
    text(M+10,top,left[0]+': '+left[1],8,false,muted);
    if(right)text(M+270,top,right[0]+': '+right[1],8,false,muted);
    top+=12;
   }
   if(description.length){text(M+10,top,'Detalhes:',8,true,accent);top+=11;description.forEach(line=>{text(M+10,top,line,8,false,ink);top+=11})}
   y+=height;
  }
  y+=3;
 }
 if(!ordered.length)paragraph('Este fluxo ainda não possui etapas configuradas.');
 end();
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'],kids=[];
 for(const stream of pages){const id=objects.length+1;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream')}
 objects[1]='<< /Type /Pages /Count '+pages.length+' /Kids ['+kids.join(' ')+'] >>';
 let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((obj,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+obj+'\nendobj\n'});
 const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return new TextEncoder().encode(pdf);
}
