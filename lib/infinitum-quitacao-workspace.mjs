import {quitacaoStatus} from './infinitum-quitacao.mjs';

const text=value=>String(value??'').trim();
const normalize=value=>text(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
const digits=value=>String(value??'').replace(/\\D/g,'');

function matchesStatus(record,filter){
 if(!filter||filter==='all')return true;
 const status=quitacaoStatus(record),operational=normalize(record.status_operacional);
 if(filter==='reported')return status.reportedPaid;
 if(filter==='in_progress')return /andamento/.test(operational);
 if(filter==='critical')return /critico/.test(operational);
 if(filter==='seized')return /apreendid/.test(operational);
 if(filter==='partial')return status.tone==='partial';
 if(filter==='pending')return status.tone==='pending';
 if(filter==='cancelled')return status.tone==='cancelled';
 if(filter==='unreported')return !text(record.status_operacional)&&!text(record.status_pagamento)&&!text(record.status_detalhe);
 if(filter==='other')return status.tone==='neutral'&&!/andamento/.test(operational);
 return true;
}

export function filterQuitacaoRecords(records=[],{search='',status='all',type='all'}={}){
 const query=normalize(search),numericQuery=digits(search);
 return [...(Array.isArray(records)?records:[])].filter(record=>{
  if(type!=='all'&&record.record_type!==type)return false;
  if(!matchesStatus(record,status))return false;
  if(!query)return true;
  const values=[
   record.cliente,record.cpf,record.telefone,record.financeira,record.consultor,
   record.homologacao,record.status_operacional,record.status_pagamento,
   record.status_detalhe,record.source_file,record.source_sheet,record.record_type,
   record.negociador,record.forma_pagamento,record.observacoes,record.atraso,
   record.data_venda,record.data_quitacao,record.source_row
  ];
  return values.some(value=>normalize(value).includes(query)||(numericQuery.length>=4&&digits(value).includes(numericQuery)));
 }).sort((a,b)=>{
  const da=text(a.data_venda||a.snapshot_at).slice(0,10);
  const db=text(b.data_venda||b.snapshot_at).slice(0,10);
  return db.localeCompare(da)||text(a.source_sheet).localeCompare(text(b.source_sheet),'pt-BR')||Number(a.source_row||0)-Number(b.source_row||0);
 });
}

const CSV_COLUMNS=[
 ['Cliente','cliente'],['CPF','cpf'],['Telefone','telefone'],['Tipo de registro','record_type'],
 ['Arquivo de origem','source_file'],['Aba de origem','source_sheet'],['Linha de origem','source_row'],
 ['Data da venda','data_venda'],['Data da quitação informada','data_quitacao'],
 ['Financeira','financeira'],['Consultor','consultor'],['Valor da venda','valor_venda'],
 ['Valor de homologação','valor_homologacao'],['Valor final','valor_final'],
 ['Saldo devedor','valor_devedor'],['Valor estimado','valor_estimado'],['Valor atual','valor_atual'],
 ['Valor real','valor_real'],['Status operacional original','status_operacional'],
 ['Status de pagamento informado','status_pagamento'],['Detalhe original do status','status_detalhe'],
 ['Situação interpretada',null],['Forma de pagamento','forma_pagamento'],['Desconto','desconto'],
 ['Negociador / assessoria','negociador'],['Último contato','ultimo_contato'],
 ['Próximo retorno','proximo_retorno'],['Tempo de espera','tempo_espera'],['Atraso','atraso'],
 ['Observações','observacoes']
];
function csvCell(value){
 let raw=String(value??'');
 if(/^[\s]*[=+@-]/.test(raw))raw="'"+raw;
 return '"'+raw.replace(/"/g,'""')+'"';
}
export function buildQuitacaoCsv(records=[]){
 const lines=[CSV_COLUMNS.map(([label])=>csvCell(label)).join(';')];
 for(const record of Array.isArray(records)?records:[]){
  const line=CSV_COLUMNS.map(([,key])=>csvCell(key?record[key]:quitacaoStatus(record).label)).join(';');
  lines.push(line);
 }
 return '\uFEFF'+lines.join('\r\n');
}
