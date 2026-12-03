'use client';
import {useMemo,useState} from 'react';
import {Download,BarChart3,Users} from 'lucide-react';
import {summarizeCommercial} from '../lib/infinitum-commercial.mjs';
import {buildCommercialPdf} from '../lib/executive-pdf.mjs';
const fmt=v=>Number(v||0).toLocaleString('pt-BR');
const money=v=>v==null?'—':Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function Kpi({title,value,detail}){return <div className="ii-dashboard-kpi"><small>{title}</small><strong>{value}</strong><small>{detail}</small></div>}
function Breakdown({title,items}){const max=Math.max(1,...items.map(r=>r.count));return <section className="ii-dashboard-section"><h3>{title}</h3>{!items.length?<p className="inf-note">Nenhum lançamento nesse recorte.</p>:<div className="ii-table-wrap"><table className="ii-table"><thead><tr><th>Categoria</th><th>Vendas</th><th>Bruto informado</th><th>Líquido informado</th><th>Valor histórico</th></tr></thead><tbody>{items.map(r=><tr key={r.label}><td><strong>{r.label}</strong><div className="ii-dashboard-bar" aria-hidden="true"><i style={{width:(r.count/max*100)+'%'}}/></div></td><td>{fmt(r.count)}</td><td>{money(r.gross)}</td><td>{money(r.net)}</td><td>{money(r.historical)}</td></tr>)}</tbody></table></div>}</section>}
export default function CommercialDashboard({directory,ready,loading,warnings=[],onClients}){
 const [year,setYear]=useState('todos'),[error,setError]=useState('');
 const model=useMemo(()=>summarizeCommercial(directory,{year}),[directory,year]);
 const period=year==='todos'?'Todos os anos':year==='SEM DATA'?'Sem data':year;
 function download(){setError('');try{const bytes=buildCommercialPdf(model,{period,warnings});const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download='infinitum-relatorio-comercial-'+year.toLowerCase().replaceAll(' ','-')+'.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setError(e.message)}}
 return <section className="inf-panel ii-dashboard"><div className="ii-results-head"><div><h2><BarChart3 size={20}/> Desempenho comercial</h2><p>Vendas, produtos e consultores da base histórica, sem duplicar lançamentos.</p></div><div className="reference-actions"><button type="button" className="inf-btn" onClick={onClients}><Users size={16}/> Clientes</button><button type="button" className="inf-btn primary" disabled={!ready||loading} onClick={download}><Download size={16}/> Exportar PDF</button></div></div>
 <label className="ii-dashboard-filter">Período <select value={year} onChange={e=>setYear(e.target.value)}><option value="todos">Todos os anos</option>{model.years.map(r=><option key={r.label} value={r.label==='SEM DATA'?'Sem data':r.label}>{r.label==='SEM DATA'?'Sem data':r.label}</option>)}</select></label>
 {error&&<p role="alert">{error}</p>}{loading?<p role="status">Carregando base comercial…</p>:!ready?<p role="alert">Dados comerciais indisponíveis. Atualize a consulta.</p>:<>
 <div className="ii-dashboard-kpis"><Kpi title="Vendas registradas" value={fmt(model.count)} detail={fmt(model.clientCount)+' clientes'}/><Kpi title="Valor bruto informado" value={money(model.gross)} detail="Vendas com bruto identificado"/><Kpi title="Valor líquido informado" value={money(model.net)} detail="Vendas com líquido identificado"/><Kpi title="Valor histórico" value={money(model.historical)} detail="Registros antigos sem bruto/líquido"/></div>
 <p className="inf-note">Os valores históricos representam os dados da fonte, não pagamentos confirmados. Bruto, líquido e histórico são exibidos separadamente; não devem ser somados. Produtos sem informação continuam no grupo Não informado. {fmt(model.undated)} vendas sem data no recorte.</p>
 <Breakdown title="Vendas por produto" items={model.products}/><Breakdown title="Vendas por consultor" items={model.consultants}/><Breakdown title="Evolução mensal" items={model.months}/>
 <section className="ii-dashboard-section"><h3>Financeiro operacional</h3><div className="ii-dashboard-kpis"><Kpi title="Negócios" value={fmt(model.deals)} detail="Registros comerciais"/><Kpi title="Contas" value={fmt(model.receivables)} detail="Registros financeiros"/><Kpi title="Recebimentos registrados" value={money(model.received)} detail="Situação paga e data informada"/><Kpi title="Contas em aberto" value={money(model.pending)} detail="Não inclui vendas históricas"/></div></section></>}
 </section>
}
