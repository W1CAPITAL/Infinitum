'use client';
import SecuredWorkspace from '../../components/secured-workspace';
import InfinitumIntegral from '../../components/infinitum-integral';
export default function Page(){return <SecuredWorkspace active="Gestão integrada">{({db,session})=><InfinitumIntegral db={db} session={session}/>}</SecuredWorkspace>}
