'use client';
import SecuredWorkspace from '../../components/secured-workspace';
import InfinitumQuitacaoWorkspace from '../../components/infinitum-quitacao-workspace';
export default function Page(){
 return <SecuredWorkspace active="Quitação">{({db,session})=><InfinitumQuitacaoWorkspace db={db} session={session}/>}</SecuredWorkspace>;
}
