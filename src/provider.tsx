import React, { createContext, useContext, useEffect, useState,useCallback } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Session } from '@supabase/supabase-js';
import { cloud,scopedCloud } from './cloud';
import { store,useLibrary } from './store';
import { catalog as seed } from './catalog';
import { Fragrance, items,isFragrance } from './domain';
const Context = createContext<{ catalog: Fragrance[]; session: Session | null; premium: boolean; sync: () => Promise<void>; syncStatus: string; refreshCatalog: () => Promise<void>; refreshEntitlement:()=>Promise<void>; notice: (s:string)=>void; message: string }>({ catalog: seed, session: null, premium: false, sync: async () => {}, syncStatus: 'On this device', refreshCatalog: async()=>{},refreshEntitlement:async()=>{}, notice:()=>{}, message:'' });
export function LibraryProvider({ children }: { children: React.ReactNode }) {
 const { state }=useLibrary();
 const [session,setSession]=useState<Session|null>(null);
 const [remote,setRemote]=useState<Fragrance[]>([]);
 const [premium,setPremium]=useState(false);
 const [syncStatus,setSyncStatus]=useState('On this device');
 const [message,setMessage]=useState('');
 const notice=(s:string)=>setMessage(s);
 const refreshEntitlement=async()=>{if(!session||!cloud)return;const result=await cloud.from('entitlements').select('premium,expires_at').eq('user_id',session.user.id).maybeSingle();if(result.error)throw result.error;setPremium(!!result.data?.premium&&(!result.data.expires_at||Date.parse(result.data.expires_at)>Date.now()));};
 const refreshCatalog=async()=>{
  if (!cloud) return;
  const found:Fragrance[]=[];
  for(let page=0;;page++){
    const {data,error}=await cloud.from('catalog').select('payload').eq('published',true).order('id').range(page*500,page*500+499);
    if(error)throw error;found.push(...(data??[]).map(r=>r.payload).filter(isFragrance));if((data??[]).length<500)break;
  }
  await AsyncStorage.setItem('scent.catalog.v1',JSON.stringify(found));
  setRemote(found);
 };
 const sync=async()=>{
  if(!cloud||!session) return;
  if(syncing) return;
  syncing=true;setSyncStatus('Syncing…');
  try {const client=scopedCloud(session.access_token);if(!client)return;await store.sync(client,session.user.id);const n=Object.keys(store.get().conflicts).length;setSyncStatus(n?`${n} changes to review`:'Backed up');}
  catch(e){setSyncStatus('Saved locally • sync paused');notice(e instanceof Error?e.message:String(e));}
  finally{syncing=false;}
 };
 const handleAuth=useCallback((_event:string,s:Session|null)=>{setSession(s);if(!s)setSyncStatus('On this device');},[]);
 useEffect(()=>{void AsyncStorage.getItem('scent.catalog.v1').then(raw=>{if(raw){const cached=JSON.parse(raw);if(Array.isArray(cached))setRemote(cached.filter(isFragrance));}}).catch(()=>{});},[]);
 useEffect(()=>{void store.hydrate(); if(!cloud)return;void cloud.auth.getSession().then(({data})=>handleAuth('INITIAL_SESSION',data.session));const {data}=cloud.auth.onAuthStateChange((event,s)=>{queueMicrotask(()=>handleAuth(event,s));});void Promise.resolve().then(refreshCatalog).catch(()=>{});return()=>data.subscription.unsubscribe();},[]);
 useEffect(()=>{let active=true;async function load(){const result=session&&cloud?await cloud.from('entitlements').select('premium,expires_at').eq('user_id',session.user.id).maybeSingle():null;const data=result?.data;if(active)setPremium(!!data?.premium&&(!data.expires_at||new Date(data.expires_at)>new Date()));if(session)await sync();}void load();return()=>{active=false;};},[session?.user.id]);
 const pendingFingerprint=Object.values(state.records).filter(r=>r.pending).map(r=>r.mutation).join('|');
 useEffect(()=>{if(!session||!pendingFingerprint)return;const timer=setTimeout(()=>void sync(),1800);return()=>clearTimeout(timer);},[pendingFingerprint,session?.user.id]);
 useEffect(()=>{const active=()=>{void sync();void refreshEntitlement().catch(()=>{});};const sub=AppState.addEventListener('change',s=>{if(s==='active')active();});if(Platform.OS==='web')window.addEventListener('online',active);return()=>{sub.remove();if(Platform.OS==='web')window.removeEventListener('online',active);};},[session?.user.id]);
 useEffect(()=>{if(!message)return;const t=setTimeout(()=>setMessage(''),7000);return()=>clearTimeout(t);},[message]);
 const map=new Map(seed.map(f=>[f.id,f]));remote.forEach(f=>map.set(f.id,f));items<Fragrance>(state,'fragrance').forEach(f=>map.set(f.id,f));
 return <Context.Provider value={{catalog:[...map.values()],session,premium,sync,syncStatus,refreshCatalog,refreshEntitlement,notice,message}}>{children}</Context.Provider>;
}
let syncing=false;
export const useApp=()=>useContext(Context);
