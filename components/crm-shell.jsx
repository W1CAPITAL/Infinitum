'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {ClipboardList,LayoutDashboard,Users,CheckCircle2,Landmark,LogOut,KeyRound,NotebookPen,Bell,Mail,BarChart3,PanelLeftOpen,PanelLeftClose,Wallet,Settings2,Gavel,CalendarDays,Scale,Target,Bot,Radar,FileText,MessageSquare,Clock3,BriefcaseBusiness,BookOpen,UserRoundCheck,Workflow,PlugZap,ScanSearch,Search,Command,Menu,X,ShieldCheck,FileSearch,PauseCircle,ChevronDown,ArrowUpRight,Plus} from 'lucide-react';
import {CRM_AREAS,CRM_NAV_GROUPS,searchCrmAreas,isNavGroupOpen,resolveWorkspaceGroup} from '../lib/crm-navigation.mjs';
import {CRM_THEMES,resolveTheme} from '../lib/crm-themes.mjs';
import {getClient} from '../lib/supabase-client';
import {DEMO_GUEST_EMAIL} from '../lib/demo-tenant.mjs';

import {applyAppearanceToDocument,safeAppearance} from '../lib/appearance-settings.mjs';

function preferredTheme(){try{
 const stored=localStorage.getItem('projectw1sc.crm-theme'),selected=resolveTheme(stored);
 if(stored!==selected)localStorage.setItem('projectw1sc.crm-theme',selected);
 return selected;
}catch{return 'infinitum';}}
const displayLabels={ 'Painel jurídico':'Dashboard','WhatsApp':'Comunicação','Peças e petições':'Documentos','Fluxos (POP)':'Procedimentos','Mini Agentes':'Agentes','Scanner judicial':'Scanner judicial' };
const icons={
 'Painel jurídico':BriefcaseBusiness,'Clientes':Users,'Processos':Gavel,'Quitação':Wallet,'Encerrados':CheckCircle2,'Atividades':ClipboardList,'Análises internas':NotebookPen,'Scanner judicial':ScanSearch,
 'Prazos':Clock3,'Tarefas':ClipboardList,'Vencidos':Clock3,'Supervisão':ShieldCheck,'Fases e provas':FileSearch,'Processos parados':PauseCircle,'Fluxos (POP)':Workflow,'Audiências':CalendarDays,'Agenda':CalendarDays,'Peças e petições':FileText,
 'WhatsApp':MessageSquare,'Leads':Target,'Gerador de processos':Radar,
 'Superagente':Bot,'Mini Agentes':UserRoundCheck,'Relatórios':BarChart3,
 'Integrações':PlugZap,'Configurações':Settings2,'Gestão integrada':BarChart3
};
export default function CrmShell({active='Painel jurídico',email='',onNavigate,onSignOut,onPassword,overdueCount=0,children}){
 const pathname=usePathname()||'/';
 const router=useRouter();
 const [sidebarExpanded,setSidebarExpanded]=useState(false);
 const [mobileMenuOpen,setMobileMenuOpen]=useState(false);
 const [sidebarPinned,setSidebarPinned]=useState(false);
 const [collapsedGroups,setCollapsedGroups]=useState([]);
 function toggleGroup(label){setCollapsedGroups(prev=>prev.includes(label)?prev.filter(x=>x!==label):[...prev,label])}
 useEffect(()=>{if(window.innerWidth<880)setSidebarExpanded(false);else{let pinned=true;try{pinned=localStorage.getItem('infinitum.sidebar.pinned')!=='0'}catch{}setSidebarPinned(pinned);setSidebarExpanded(pinned)}},[]);
 function toggleSidebar(){const next=!sidebarPinned;setSidebarPinned(next);setSidebarExpanded(next);try{localStorage.setItem('infinitum.sidebar.pinned',next?'1':'0')}catch{}}
 const menuExpanded=sidebarPinned||sidebarExpanded;
 const currentArea=CRM_NAV_GROUPS.flatMap(group=>group.items).find(item=>item.path===pathname)||CRM_NAV_GROUPS.flatMap(group=>group.items).find(item=>item.label===active);
 const CurrentIcon=icons[currentArea?.label]||LayoutDashboard;
 const currentGroup=CRM_NAV_GROUPS.find(g=>g.items.some(item=>item.key===currentArea?.key));
 const [workspaceSelection,setWorkspaceSelection]=useState(null);
 const selectedGroup=resolveWorkspaceGroup(pathname,currentArea?.key,workspaceSelection);
 const groupIcons=[LayoutDashboard,BriefcaseBusiness,Scale,MessageSquare,Settings2];
 const groupNames=['Gestão','Operação','Jurídico','Conexões','Admin'];
 const [navSearch,setNavSearch]=useState('');
 const navSearchRef=useRef(null);
 const matches=searchCrmAreas(navSearch);
 const [navIndex,setNavIndex]=useState(0);
 const [prepareModel,setPrepareModel]=useState(false);
 useEffect(()=>{try{setPrepareModel(localStorage.getItem('infinitum.qwen.preinstall.enabled')==='1')}catch{}},[]);
 function toggleModel(){const next=!prepareModel;try{localStorage.setItem('infinitum.qwen.preinstall.enabled',next?'1':'0');setPrepareModel(next);window.dispatchEvent(new Event('infinitum:qwen-preinstall'))}catch{}}
 const searchChoices=navSearch.trim()?matches:CRM_NAV_GROUPS[0].items;
 function searchKey(event){if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();setNavIndex(i=>Math.max(0,Math.min(searchChoices.length-1,i+(event.key==='ArrowDown'?1:-1))))}else if(event.key==='Enter'&&searchChoices[navIndex]){event.preventDefault();router.push(searchChoices[navIndex].path);setNavSearch('');setNavIndex(0);navSearchRef.current?.blur()}}
 const [profile,setProfile]=useState({display_name:'',avatar_path:''});
 const [avatarUrl,setAvatarUrl]=useState('');
 const appearanceRef=useRef({colors:{},backgroundUrl:''});
 useEffect(()=>{
  const db=getClient();if(!db)return;
  let alive=true;
  let request=0,previousPhotoUrl='',previousBackgroundUrl='',refreshTimer=null;
  async function refreshProfile(){
   const current=++request;
   const {data,error}=await db.auth.getUser();
   if(!alive||current!==request)return;
   if(error||!data?.user){setProfile({display_name:'',avatar_path:''});setAvatarUrl('');appearanceRef.current={colors:{},backgroundUrl:''};if(previousPhotoUrl)URL.revokeObjectURL(previousPhotoUrl);previousPhotoUrl='';return}
   const user=data.user,metadata=user.user_metadata||{};
   setProfile({display_name:String(metadata.display_name||metadata.full_name||''),avatar_path:String(metadata.avatar_path||'')});
   const {data:{session}}=await db.auth.getSession();
   const headers=session?.access_token?{Authorization:'Bearer '+session.access_token}:{};
   const [photo,background]=await Promise.all([
    metadata.avatar_path?fetch('/api/profile/media?type=avatar',{headers,cache:'no-store'}):Promise.resolve(null),
    Promise.resolve(null)
   ]);
   if(!alive||current!==request)return;
   const [photoUrl,backgroundUrl]=await Promise.all([photo?.ok?photo.blob().then(URL.createObjectURL):Promise.resolve(''),background?.ok?background.blob().then(URL.createObjectURL):Promise.resolve('')]);
   if(!alive||current!==request){if(photoUrl)URL.revokeObjectURL(photoUrl);if(backgroundUrl)URL.revokeObjectURL(backgroundUrl);return}
   if(previousPhotoUrl)URL.revokeObjectURL(previousPhotoUrl);if(previousBackgroundUrl)URL.revokeObjectURL(previousBackgroundUrl);
   previousPhotoUrl=photoUrl;previousBackgroundUrl=backgroundUrl;setAvatarUrl(photoUrl);
   const savedTheme=resolveTheme(user.user_metadata?.crm_theme||preferredTheme());
   try{localStorage.setItem('projectw1sc.crm-theme',savedTheme)}catch{}
   const palette=CRM_THEMES.find(t=>t.id===savedTheme);
   const colors=safeAppearance(metadata.crm_colors||{},palette);
   appearanceRef.current={colors,backgroundUrl:''};
   applyAppearanceToDocument(document.documentElement,palette,colors,'');

  }
  function scheduleRefresh(){if(refreshTimer)window.clearTimeout(refreshTimer);refreshTimer=window.setTimeout(()=>{refreshProfile().catch(()=>{})},0)}
  const {data:{subscription}}=db.auth.onAuthStateChange(()=>{scheduleRefresh()});
  window.addEventListener('projectw1sc:profile-change',scheduleRefresh);
  window.addEventListener('projectw1sc:appearance-change',scheduleRefresh);
  refreshProfile().catch(()=>{});
  return()=>{alive=false;if(refreshTimer)window.clearTimeout(refreshTimer);if(previousPhotoUrl)URL.revokeObjectURL(previousPhotoUrl);if(previousBackgroundUrl)URL.revokeObjectURL(previousBackgroundUrl);subscription.unsubscribe();window.removeEventListener('projectw1sc:profile-change',scheduleRefresh);window.removeEventListener('projectw1sc:appearance-change',scheduleRefresh)};
 },[]);
  const sidebarRef=useRef(null);
 // O tema é uma preferência real; navegação e refresh não devem redefini-lo.
 useEffect(()=>{
  function syncTheme(){
   const selected=preferredTheme();
   const palette=CRM_THEMES.find(t=>t.id===selected);
   applyAppearanceToDocument(document.documentElement,palette,safeAppearance(appearanceRef.current.colors,palette),'');

  }
  window.addEventListener('projectw1sc:theme-change',syncTheme);
  syncTheme();
  return()=>window.removeEventListener('projectw1sc:theme-change',syncTheme);
 },[]);
 useEffect(()=>{
  function onPointerDown(event){
   if(!sidebarPinned&&!sidebarRef.current?.contains(event.target))setSidebarExpanded(false);
  }
  function onKeyDown(event){
   if(event.key==='Escape'){if(!sidebarPinned)setSidebarExpanded(false);setMobileMenuOpen(false)}
  }
  function onCommandKey(event){
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
    event.preventDefault();navSearchRef.current?.focus();
   }
   if(event.key==='Escape')setNavSearch('');
  }
  document.addEventListener('keydown',onCommandKey);
  document.addEventListener('pointerdown',onPointerDown,true);
  document.addEventListener('keydown',onKeyDown);
  return()=>{
   document.removeEventListener('keydown',onCommandKey);
   document.removeEventListener('pointerdown',onPointerDown,true);
   document.removeEventListener('keydown',onKeyDown);
  };
 },[sidebarPinned]);

 return <div className={'app-shell blackhole-studio-shell inf-workspace-v2 inf-signature-shell inf-studio-chrome inf-editorial-shell '+(menuExpanded?'sidebar-expanded':'sidebar-collapsed')+(sidebarPinned?' sidebar-pinned':'')}>
  <aside ref={sidebarRef} className="app-sidebar"
    onPointerEnter={()=>setSidebarExpanded(true)}
    onPointerLeave={()=>{if(!sidebarPinned)setSidebarExpanded(false)}}
    onFocusCapture={()=>setSidebarExpanded(true)}
    onBlurCapture={event=>{if(!sidebarPinned&&!event.currentTarget.contains(event.relatedTarget))setSidebarExpanded(false)}}>
   <div className="app-identity"><Link prefetch={false} href="/" className="pr-brand" aria-label="INFINITUM — Painel jurídico"><img className="pr-brand-symbol" src="/branding/infinitum-symbol-preto.svg" alt="" width="46" height="24"/><strong className="pr-brand-name">INFINITUM</strong><small className="pr-brand-sub">GESTÃO JURÍDICA</small></Link>
    <button type="button" className="app-sidebar-toggle" aria-label={sidebarPinned?'Recolher menu lateral':'Fixar menu lateral'} aria-expanded={sidebarExpanded} aria-pressed={sidebarPinned} title={sidebarPinned?'Recolher menu':'Fixar menu aberto'} onClick={toggleSidebar}>{menuExpanded?<PanelLeftClose size={19}/>:<PanelLeftOpen size={19}/>}</button>
    <Link className="app-brand-link" href="/" aria-label="INFINITUM — Painel jurídico" title="Ir ao painel jurídico" prefetch={false}>
     <img className="app-brand-compact" src="/branding/blackhole-symbol.svg" alt="" width="54" height="58"/>
     <img className="app-brand-full" src="/branding/blackhole-logo.svg" alt="" width="202" height="65"/>
    </Link>
   </div>
   <div className="app-mobile-account">
    {onPassword?<button type="button" onClick={onPassword} aria-label="Alterar senha"><KeyRound size={16}/></button>:<a href="/?senha=1" aria-label="Alterar senha"><KeyRound size={16}/></a>}
    <button type="button" onClick={onSignOut} aria-label="Sair da conta"><LogOut size={16}/></button>
   </div>
   <div className="inf-sidebar-context"><span className="inf-sidebar-context-icon"><ShieldCheck size={19}/></span><div><strong>Escritório digital</strong><small>Ambiente privado de trabalho</small></div></div>
   <div className="inf-category-rail" role="group" aria-label="Espaços de trabalho">{CRM_NAV_GROUPS.map((group,i)=>{const Icon=groupIcons[i];return <button type="button" key={group.label} title={group.label} aria-label={group.label} aria-pressed={selectedGroup===group.label} onClick={()=>{setWorkspaceSelection({path:pathname,label:group.label});setSidebarExpanded(true);setCollapsedGroups(prev=>prev.filter(x=>x!==group.label));requestAnimationFrame(()=>sidebarRef.current?.querySelectorAll('.inf-nav-group')[i]?.scrollIntoView({block:'nearest'}))}}><Icon size={20}/><span>{groupNames[i]}</span></button>})}</div>
   <div className="app-section-name">ESPAÇO DE TRABALHO</div>
   <nav aria-label="Navegação principal" className="app-nav">
    {CRM_NAV_GROUPS.map(group=>{const groupOpen=!menuExpanded||isNavGroupOpen(group.label,currentArea?.key,collapsedGroups);return <section key={group.label} className="inf-nav-group" aria-label={group.label}><h2><button className="inf-nav-group-toggle" type="button" aria-expanded={groupOpen} onClick={()=>toggleGroup(group.label)}><span>{group.label}</span><ChevronDown size={13}/></button></h2>{groupOpen&&group.items.map(item=>{
     const Icon=icons[item.label];
     return <Link key={item.key} href={item.path} prefetch={false} aria-current={(pathname===item.path||currentArea?.key===item.key)?'page':undefined} className={'app-nav-link '+((pathname===item.path||currentArea?.key===item.key)?'active':'')} title={item.name+' — '+item.description} aria-label={item.name} onClick={e=>{
       if(onNavigate&&!['Clientes','Processos','Quitação','Encerrados','Atividades','Análises internas','Scanner judicial','Prazos','Tarefas','Vencidos','Fases e provas','Processos parados','Fluxos (POP)','Audiências','Agenda','Peças e petições','WhatsApp','Leads','Superagente','Mini Agentes','Gerador de processos','Relatórios','Integrações','Configurações'].includes(item.label)&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
        e.preventDefault();onNavigate(item.label);setSidebarExpanded(false);
       }
      }} ><span className="inf-nav-icon"><Icon size={19} aria-hidden="true"/></span><span className="inf-nav-text"><strong>{item.name}</strong>{(pathname===item.path||currentArea?.key===item.key)&&<small className="inf-nav-description">{item.description}</small>}</span>{item.key==='vencidos'&&overdueCount>0&&<b className="inf-nav-count">{overdueCount}</b>}</Link>;
    })}</section>})}
   </nav>
   <div className="inf-sidebar-shortcuts"><span>ACESSO RÁPIDO</span><Link prefetch={false} href="/processos"><BriefcaseBusiness size={16}/> Carteira</Link><Link prefetch={false} href="/tarefas?status=hoje"><ClipboardList size={16}/> Minha rotina</Link><Link prefetch={false} href="/relatorios"><BarChart3 size={16}/> Relatórios</Link></div>
   <footer className="app-nav-footer">
    <div className="app-private"><span>Operação privada com trilha de auditoria.</span></div>
    <Link prefetch={false} href="/configuracoes" className="inf-signature-profile" title="Configurações do perfil"><span className="inf-profile-avatar">{avatarUrl?<img src={avatarUrl} alt=""/>:(profile.display_name||email||'W').charAt(0).toUpperCase()}</span><span><strong>{profile.display_name||'Meu perfil'}</strong><small>{email}</small></span><ArrowUpRight size={14}/></Link>
    <div className="app-account-actions">
     {onPassword?<button onClick={onPassword} type="button"><KeyRound size={14}/> Alterar senha</button>:<a href="/?senha=1"><KeyRound size={14}/> Alterar senha</a>}
     <button onClick={onSignOut} type="button"><LogOut size={14}/> Sair</button>
    </div>
    <small className="app-copyright" aria-label="Direitos autorais da W1 Capital">© 2026 INFINITUM · W1 Capital</small>
   </footer>
  </aside>
  <div className="app-content" key={pathname} data-route={pathname}>{String(email||'').toLowerCase()===DEMO_GUEST_EMAIL&&<div className="inf-demo-banner" role="note"><ShieldCheck size={17}/><strong>AMBIENTE DE DEMONSTRAÇÃO</strong><span>Empresa, clientes, processos, leads, mensagens e movimentações são 100% fictícios. Sem consultas judiciais reais ou envio de WhatsApp.</span></div>}<div className="reference-top-tools">
   <div className="inf-signature-context"><span className="inf-context-icon"><CurrentIcon size={22}/></span><div className="blackhole-shell-breadcrumb"><img src="/branding/blackhole-symbol.svg" alt="" width="31" height="20"/><Link href="/" prefetch={false}>{currentGroup?.label||'INFINITUM'}</Link><span className="blackhole-shell-crumb-sep">/</span><span className="inf-current-area"><strong>{currentArea?.name||active}</strong><small>{currentArea?.description||'Espaço de trabalho jurídico'}</small></span></div></div>
   <div className="blackhole-shell-tools"><Link className="inf-signature-action" href="/processos" prefetch={false}><BriefcaseBusiness size={16}/><span>Carteira</span></Link>
    <div className="blackhole-shell-search"><Search size={15}/><input ref={navSearchRef} type="search" value={navSearch} onChange={e=>{setNavSearch(e.target.value);setNavIndex(0)}} onKeyDown={searchKey} aria-label="Pesquisar abas do escritório" placeholder="Localizar uma área…"/><kbd><Command size={12}/> K</kbd>
     {!!navSearch.trim()&&<div className="blackhole-shell-search-results" role="listbox">{matches.length?matches.map((x,i)=><Link key={x.key} href={x.path} prefetch={false} className={navIndex===i?'inf-command-selected':''} onClick={()=>{setNavSearch('');setNavIndex(0)}}><strong>{x.name}</strong><small>{x.description}</small></Link>):<span>Nenhuma área encontrada.</span>}</div>}
    </div>

   <span className="bh-theme-identity" title="INFINITUM · Gestão jurídica"><img src="/branding/blackhole-symbol.svg" alt="" width="29" height="19"/> INFINITUM</span>
   <button type="button" className="crm-visible-signout" onClick={onSignOut} title="Sair da conta" aria-label="Sair da conta"><LogOut size={18}/><span>Sair</span></button><Link href="/vencidos" prefetch={false} aria-label="Ver itens vencidos" title="Ver itens vencidos" className="reference-top-alert"><Bell size={20}/>{overdueCount>0&&<span className="reference-notification-dot"/>}</Link><span className="reference-top-divider"/><Link className="reference-top-avatar" href="/configuracoes" prefetch={false} title={profile.display_name||'Configurações do perfil'} aria-label="Abrir configurações do perfil">{avatarUrl?<img src={avatarUrl} alt="Foto do perfil"/>:(profile.display_name||email||'W').charAt(0).toLocaleUpperCase('pt-BR')}</Link></div></div><div className="inf-studio-frame"><nav className="inf-workspace-quick" aria-label="Atalhos de trabalho">{[{href:'/processos',label:'Carteira',Icon:Scale},{href:'/tarefas?status=hoje',label:'Hoje',Icon:Clock3},{href:'/vencidos',label:'Vencidos',Icon:ClipboardList},{href:'/agenda',label:'Agenda',Icon:CalendarDays},{href:'/whatsapp',label:'Mensagens',Icon:MessageSquare}].map(({href,label,Icon})=><Link prefetch={false} key={href} href={href} aria-current={pathname===href?'page':undefined}><Icon size={15}/><span>{label}</span></Link>)}{['/agentes','/superagente'].includes(pathname)&&<button type="button" className="inf-local-ai-opt" aria-pressed={prepareModel} onClick={toggleModel}><Bot size={15}/>{prepareModel?'Desativar preparação local':'Preparar IA local'}</button>}</nav>{children}</div>{mobileMenuOpen&&<div className="crm-mobile-more" role="dialog" aria-label="Todas as áreas do CRM"><header><strong>Todas as áreas</strong><button type="button" onClick={()=>setMobileMenuOpen(false)} aria-label="Fechar menu"><X size={19}/></button></header><div className="crm-mobile-more-links">{CRM_NAV_GROUPS.map(group=><section className="inf-mobile-group" key={group.label}><h2>{group.label}</h2>{group.items.map(item=>{const Icon=icons[item.label];return <Link href={item.path} key={item.key} prefetch={false} aria-current={pathname===item.path?'page':undefined} onClick={()=>setMobileMenuOpen(false)}><Icon size={19}/><span><strong>{item.name}</strong><small>{item.description}</small></span></Link>})}</section>)}</div><button type="button" className="crm-more-signout" onClick={onSignOut}><LogOut size={16}/> Sair da conta</button></div>}
   <nav className="crm-mobile-dock" aria-label="Navegação móvel">{[{href:'/',Icon:LayoutDashboard,name:'Início'},{href:'/tarefas',Icon:ClipboardList,name:'Tarefas'},{href:'/processos',Icon:Scale,name:'Processos'},{href:'/agenda',Icon:CalendarDays,name:'Agenda'},{href:'/whatsapp',Icon:MessageSquare,name:'Mensagens'}].map(({href,Icon,name})=><Link key={href} href={href} prefetch={false} title={name} aria-label={name}><Icon size={18}/><span>{name}</span></Link>)}<button type="button" aria-label="Todas as áreas" aria-expanded={mobileMenuOpen} onClick={()=>setMobileMenuOpen(x=>!x)}>{mobileMenuOpen?<X size={18}/>:<Menu size={18}/>}<span>Mais</span></button></nav></div>
 </div>;
}
