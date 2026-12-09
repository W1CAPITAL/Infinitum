const clean=value=>String(value??'').trim();
export function quitacaoStatus(record={}){
 const payment=clean(record.status_pagamento).toLowerCase();
 const operational=clean(record.status_operacional).toLowerCase();
 if(payment==='quitado_informado'||/^quitad[oa]$/.test(operational))return {label:'Quitado informado na planilha',tone:'reported',reportedPaid:true,verified:false};
 if(payment==='parcial_informado')return {label:'Pagamento parcial informado',tone:'partial',reportedPaid:false,verified:false};
 if(payment==='pendente_informado')return {label:'Pendente informado',tone:'pending',reportedPaid:false,verified:false};
 if(payment==='cancelado_informado')return {label:'Cancelamento informado',tone:'cancelled',reportedPaid:false,verified:false};
 if(/apreendid/.test(operational))return {label:'Apreendido — não comprova quitação',tone:'warning',reportedPaid:false,verified:false};
 if(/critico/.test(operational))return {label:'Crítico',tone:'warning',reportedPaid:false,verified:false};
 if(/andamento/.test(operational))return {label:'Em andamento',tone:'neutral',reportedPaid:false,verified:false};
 if(operational)return {label:clean(record.status_operacional),tone:'neutral',reportedPaid:false,verified:false};
 return {label:'Situação de pagamento não informada',tone:'unknown',reportedPaid:false,verified:false};
}
export function quitacaoSummary(records=[]){
 const rows=Array.isArray(records)?records:[];
 return {
  total:rows.length,
  reportedPaid:rows.filter(r=>quitacaoStatus(r).reportedPaid).length,
  inProgress:rows.filter(r=>/andamento/i.test(clean(r.status_operacional))).length,
  critical:rows.filter(r=>/critico/i.test(clean(r.status_operacional))).length,
  seized:rows.filter(r=>/apreendid/i.test(clean(r.status_operacional))).length,
  unreported:rows.filter(r=>!clean(r.status_pagamento)).length
 };
}
