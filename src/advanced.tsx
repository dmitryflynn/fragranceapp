import React,{useState} from 'react';
import {View} from 'react-native';
import {useApp} from './provider';
import {store,useLibrary} from './store';
import {Bottle,Wear,items,recommendations} from './domain';
import {Button,Chip,Input,S,T} from './ui';
export default function Advanced(){
 const {state}=useLibrary();const {catalog,notice}=useApp();const bottles=items<Bottle>(state,'bottle').filter(b=>!b.finished),wears=items<Wear>(state,'wear');
 const preferences=items<any>(state,'preference')[0]??{theme:'mineral',dislikedNotes:[],reducedMotion:false};
 const [dislikes,setDislikes]=useState<string>(preferences.dislikedNotes.join(', '));
 const owned=catalog.filter(f=>bottles.some(b=>b.fragranceId===f.id));
 const noteCounts=owned.flatMap(f=>f.notes).reduce<Record<string,number>>((a,n)=>(a[n]=(a[n]??0)+1,a),{});
 const [cutoff]=useState(()=>Date.now()-30*86400000);
 const neglected=owned.filter(f=>!wears.some(w=>w.fragranceId===f.id&&Date.parse(w.date)>=cutoff));
 const recent=wears.filter(w=>Date.parse(w.date)>=cutoff);
 const ranked=recent.reduce<Record<string,number>>((a,w)=>(a[w.fragranceId]=(a[w.fragranceId]??0)+1,a),{});
 const top=Object.entries(ranked).sort((a,b)=>b[1]-a[1])[0];
 const recs=recommendations(state,catalog,preferences.dislikedNotes);
 const save=async(patch:Record<string,unknown>)=>{try{await store.mutate('preference',{theme:preferences.theme,reducedMotion:preferences.reducedMotion,dislikedNotes:preferences.dislikedNotes,...patch},'preferences');notice('Preferences saved');}catch(e){notice(String(e));}};
 return <View style={{gap:20}}><View style={S.rule}/><T kind="h2">Your last 30 days</T><T>{recent.length} wears recorded across {new Set(recent.map(w=>w.fragranceId)).size} fragrances.</T><T kind="small">{top?`Most reached for: ${catalog.find(f=>f.id===top[0])?.name}, with ${top[1]} wears.`:'Your next recap begins with a wear.'}</T>
 <T kind="h3">Overlapping notes</T><T kind="small">Shared notes don't prove that two fragrances smell alike.</T><View style={S.chips}>{Object.entries(noteCounts).filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([note,n])=><Chip key={note} label={`${note} · ${n} fragrances`}/>)}</View>{!Object.values(noteCounts).some(n=>n>1)&&<T kind="small">No repeated key notes in your current collection.</T>}
 <T kind="h3">A bottle to revisit</T><T kind="small">No recorded wear in the past 30 days; this isn't a measured usage history.</T>{neglected.slice(0,6).map(f=><T key={f.id}>{f.name} · {f.brand}</T>)}
 <T kind="h3">Guide your next samples</T><Input label="Notes to exclude (comma separated, match catalog spelling)" value={dislikes} onChangeText={setDislikes}/><Button title="Save recommendation preferences" secondary onPress={()=>void save({dislikedNotes:dislikes.split(',').map(n=>n.trim()).filter(Boolean)})}/>{recs.map(r=><View key={r.fragrance.id} style={S.card}><T kind="h3">{r.fragrance.name}</T><T kind="small">{r.reason}</T></View>)}
 <T kind="h3">Your shelf backdrop</T><View style={S.chips}>{['mineral','gallery','botanical'].map(theme=><Chip key={theme} label={theme} selected={preferences.theme===theme} onPress={()=>void save({theme})}/>)}</View><T kind="small">The theme changes the backdrop of your collection cards.</T></View>;
}
