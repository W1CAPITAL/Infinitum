'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {Download,RefreshCw,Search,Wallet,CheckCircle2,Clock3,AlertTriangle,Archive,FileSpreadsheet,ExternalLink} from 'lucide-react';
import {resolveCompanyAccess} from '../lib/lexis-shared-portfolio.mjs';
import {fetchDirectoryRows} from '../lib/infinitum-client-directory.mjs';
import {quitacaoStatus,quitacaoSummary} from '../lib/infinitum-quitacao.mjs';
import {buildQuitacaoCsv,filterQuitacaoRecords} from '../lib/infinitum-quitacao-workspace.mjs';
import './infinitum-quitacao.css';

const PAGE_SIZE=50;
// Esta carteira mantém cada linha da fonte original separada; a Ficha 360 usa a mesma origem.
const COLUMNS='id,empresa_id,cliente_operacao_id,cliente,cpf,telefone,source_file,source_sheet,source_row,record_type,data_venda,data_quitacao,snapshot_at,valor_venda,valor_homologacao,valor_final,valor_devedor,valor_estimado,valor_atual,valor_real,financeira,consultor,homologacao,status_operacional,status_pagamento,status_detalhe,ultimo_contato,proximo_retorno,tempo_espera,atraso,forma_pagamento,desconto,negociador,observacoes';
const TYPE_LABELS={kawan_tracking:'Acompanhamento KAWAN',legacy_tracking:'Acompanhamento histórico 2024',sales_quit:'Registro de venda / quitação',quitados:'Registro na aba Quitados',irreversivel:'Acompanhamento de apreensão'};
const STATUS_OPTIONS=[
 ['all','Todas as situações'],['reported','Quitado informado'],['in_progress','Em andamento'],
 ['critical','Crítico'],['seized','Apreendido'],['partial','Pagamento parcial'],
 ['pending','Pendente'],['cancelled','Cancelamento'],['unreported','Sem situação informada'],['other','Outras situações']
];
const money=value=>value==null||value===''?'—':Number(value).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=value=>{if(!value)return '—';const s=String(value).slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):s};
const fmt=value=>Number(value||0).toLocaleString('pt-BR');

function Detail({record}){
 const fields=[
  ['CPF',record.cpf],['Telefone',record.telefone],['Data da venda',date(record.data_venda)],
  ['Data da quitação informada',date(record.data_quitacao)],['Valor da venda',money(record.valor_venda)],
  ['Valor de homologação',money(record.valor_homologacao)],['Valor final',money(record.valor_final)],
  ['Saldo devedor',money(record.valor_devedor)],['Valor estimado',money(record.valor_estimado)],
  ['Valor atual',money(record.valor_atual)],['Valor real',money(record.valor_real)],
  ['Financeira',record.financeira],['Consultor',record.consultor],['Homologação',record.homologacao],
  ['Status operacional original',record.status_operacional],['Status de pagamento informado',record.status_pagamento],
  ['Detalhe original do status',record.status_detalhe],['Último contato',date(record.ultimo_contato)],
  ['Próximo retorno',date(record.proximo_retorno)],['Tempo de espera',record.tempo_espera],
  ['Atraso',record.atraso],['Forma de pagamento',record.forma_pagamento],['Desconto',record.desconto],
  ['Negociador / assessoria',record.negociador],['Observações',record.observacoes],
  ['Arquivo de origem',record.source_file],['Aba de origem',record.source_sheet],
  ['Linha de origem',record.source_row],['Identificador da ficha',record.cliente_operacao_id]
 ].filter(([,value])=>value!=null&&value!==''&&value!=='—');
 return <details className="inf-q-details"><summary>Detalhes e origem</summary><dl>{fields.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></details>;
}

export default function InfinitumQuitacaoWorkspace({db,session}){
 const [records,setRecords]=useState([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [search,setSearch]=useState('');
 const [status,setStatus]=useState('all');
 const [type,setType]=useState('all');
 const [page,setPage]=useState(0);

 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{
   const profileResult=await db.from('usuarios')
    .select('id,auth_user_id,empresa_id,nome,cargo,role')
    .eq('auth_user_id',session.user.id).limit(2);
   if(profileResult.error)throw Error('Não foi possível confirmar o vínculo com a empresa: '+profileResult.error.message);
   const profile=resolveCompanyAccess(profileResult.data||[],session.user.id);
   if(!profile?.empresa_id)throw Error('Conta sem vínculo único e autorizado com uma empresa.');
   const rows=await fetchDirectoryRows(db,'infinitum_quitacao_registros_v1',COLUMNS,profile.empresa_id,['source_sheet','source_row']);
   setRecords(rows);
   setPage(0);
  }catch(e){setError(String(e?.message||e));setRecords([])}
  finally{setLoading(false)}
 },[db,session.user.id]);

 useEffect(()=>{load()},[load]);
 const filtered=useMemo(()=>filterQuitacaoRecords(records,{search,status,type}),[records,search,status,type]);
 const summary=useMemo(()=>quitacaoSummary(records),[records]);
 const linkedCount=useMemo(()=>records.filter(record=>!!record.cliente_operacao_id).length,[records]);
 const pageCount=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
 const currentPage=Math.min(page,pageCount-1);
 const visible=filtered.slice(currentPage*PAGE_SIZE,(currentPage+1)*PAGE_SIZE);

 function exportCsv(){
  const csv=buildQuitacaoCsv(filtered);
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download='infinitum-registros-de-quitacao.csv';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }

 return <main className="inf-studio inf-q-page" data-infinitum-area="quitacao">
  <header className="inf-q-header">
   <div><div className="reference-overline">INFINITUM · CONTROLE DE QUITAÇÃO</div><h1>Quitação</h1>
    <p>Carteira exclusiva dos registros de quitação e acompanhamento importados das fontes do escritório.</p></div>
   <div className="reference-actions">
    <button className="inf-btn" type="button" onClick={load} disabled={loading}><RefreshCw size={16}/> Atualizar</button>
    <button className="inf-btn primary" type="button" onClick={exportCsv} disabled={loading||!filtered.length}><Download size={16}/> Exportar CSV</button>
   </div>
  </header>
  {error&&<p className="inf-note" role="alert">{error}</p>}
  <p className="inf-q-source-note"><Wallet size={15}/> Consulta somente de leitura. Os status preservam o texto das planilhas; “Quitado informado” não equivale a comprovante bancário ou conciliação confirmada.</p>
  <section className="inf-q-kpis" aria-label="Indicadores de quitação">
   <article><span><FileSpreadsheet size={16}/> Registros</span><strong>{loading?'—':fmt(summary.total)}</strong><small>Linhas importadas</small></article>
   <article><span><CheckCircle2 size={16}/> Quitado informado</span><strong>{loading?'—':fmt(summary.reportedPaid)}</strong><small>Indicação da fonte</small></article>
   <article><span><Clock3 size={16}/> Em andamento</span><strong>{loading?'—':fmt(summary.inProgress)}</strong><small>Acompanhamento aberto</small></article>
   <article><span><AlertTriangle size={16}/> Críticos</span><strong>{loading?'—':fmt(summary.critical)}</strong><small>Status crítico na origem</small></article>
   <article><span><Archive size={16}/> Apreendidos</span><strong>{loading?'—':fmt(summary.seized)}</strong><small>Não comprova quitação</small></article>
   <article><span><ExternalLink size={16}/> Com Ficha 360°</span><strong>{loading?'—':fmt(linkedCount)}</strong><small>Vínculo direto confirmado</small></article>
  </section>
  <section className="inf-panel inf-q-register">
   <div className="inf-q-register-head"><div><h2>Registros de quitação</h2><p>Uma linha por registro original, sem somar ou substituir lançamentos.</p></div><span>{loading?'Consultando…':fmt(filtered.length)+' de '+fmt(records.length)+' registros'}</span></div>
   <div className="inf-q-filters">
    <label className="inf-q-search"><Search size={16}/><input aria-label="Buscar quitação" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} placeholder="Buscar cliente, CPF, financeira, consultor ou origem"/></label>
    <label> Situação <select aria-label="Filtrar situação da quitação" value={status} onChange={e=>{setStatus(e.target.value);setPage(0)}}>{STATUS_OPTIONS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Origem <select aria-label="Filtrar origem da quitação" value={type} onChange={e=>{setType(e.target.value);setPage(0)}}><option value="all">Todas as fontes</option>{Object.entries(TYPE_LABELS).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    {(search||status!=='all'||type!=='all')&&<button type="button" className="inf-btn" onClick={()=>{setSearch('');setStatus('all');setType('all');setPage(0)}}>Limpar filtros</button>}
   </div>
   {loading?<p className="inf-note">Carregando registros de quitação da empresa…</p>:!records.length?<div className="office-list-empty">Nenhum registro de quitação foi encontrado para esta empresa.</div>:!filtered.length?<div className="office-list-empty">Nenhum registro corresponde aos filtros selecionados.</div>:<>
    <div className="inf-q-table-wrap" role="region" aria-label="Tabela de quitações" tabIndex={0}>
     <table className="inf-q-table"><thead><tr><th>Cliente / documento</th><th>Origem</th><th>Data da venda</th><th>Financeira</th><th>Valores</th><th>Situação</th><th>Detalhes</th></tr></thead>
      <tbody>{visible.map(record=>{const state=quitacaoStatus(record);return <tr key={record.id}>
       <td><strong>{record.cliente||'Cliente não informado'}</strong><small>{record.cpf||'CPF não informado'}</small>{record.cliente_operacao_id?<Link href={'/gestao-integrada?cliente='+encodeURIComponent('h:'+record.cliente_operacao_id)} className="inf-q-client-link">Abrir Ficha 360° <ExternalLink size={12}/></Link>:<small className="inf-q-unlinked">Sem vínculo cadastral direto</small>}</td>
       <td><strong>{TYPE_LABELS[record.record_type]||'Registro de quitação'}</strong><small>{record.source_file||'Arquivo não informado'}</small><small>{record.source_sheet||'Aba não informada'} · linha {record.source_row||'—'}</small></td>
       <td>{date(record.data_venda)}</td>
       <td>{record.financeira||'—'}</td>
       <td><strong>{money(record.valor_venda)}</strong><small>Valor final: {money(record.valor_final)}</small><small>Devedor: {money(record.valor_devedor)}</small></td>
       <td><span className={'inf-q-status inf-q-status-'+state.tone}>{state.label}</span><small>{record.status_detalhe||record.status_operacional||record.status_pagamento||'Status original vazio'}</small></td>
       <td><Detail record={record}/></td>
      </tr>})}</tbody>
     </table>
    </div>
    <div className="inf-q-pagination"><span>Página {currentPage+1} de {pageCount}</span><div><button type="button" className="inf-btn" disabled={currentPage===0} onClick={()=>setPage(x=>Math.max(0,x-1))}>Anterior</button><button type="button" className="inf-btn" disabled={currentPage>=pageCount-1} onClick={()=>setPage(x=>Math.min(pageCount-1,x+1))}>Próxima</button></div></div>
   </>}
  </section>
  <p className="inf-q-footer">Fonte: <code>infinitum_quitacao_registros_v1</code> · Dados históricos preservados em modo de leitura.</p>
 </main>;
}
