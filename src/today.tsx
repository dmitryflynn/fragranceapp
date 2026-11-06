import React from 'react';
import {View} from 'react-native';
import {router} from 'expo-router';
import {useApp} from './provider';
import {useLibrary} from './store';
import {Wear,ListEntry,items} from './domain';
import {BottleArt} from './components/BottleArt';
import {Button,S,T,C} from './ui';
export default function Today(){
 const {catalog}=useApp();const {state}=useLibrary();
 const wears=items<Wear>(state,'wear').sort((a,b)=>b.date.localeCompare(a.date));
 const latest=wears[0];const fragrance=catalog.find(f=>f.id===latest?.fragranceId);
 const tests=items<ListEntry>(state,'list').filter(l=>l.status==='sampling'&&catalog.some(f=>f.id===l.fragranceId));
 return <View style={{gap:12,marginTop:24}}>
 <View style={S.between}><T kind="h2">Your rotation</T><Button title="Open journal" small secondary onPress={()=>router.push('/journal')}/></View>
 <View style={[{gap:12,paddingVertical:18,borderTopWidth:1,borderColor:C.line}]}>{fragrance&&latest?<><View style={S.row}><BottleArt fragrance={fragrance} size={58}/><View style={{flex:1,gap:5}}><T kind="small">Last recorded · {latest.date}</T><T kind="h3">{fragrance.name}</T><T kind="small">{latest.rating}/5 · {latest.occasion||'No occasion recorded'}</T></View></View>{!!latest.notes&&<T numberOfLines={2}>{latest.notes}</T>}<Button title="View last worn fragrance" secondary small onPress={()=>router.push(`/fragrance/${fragrance.id}`)}/></>:<><T kind="h3">Get to know what you actually wear</T><T kind="small">Record a fragrance and a few impressions. Your rotation grows from your own history.</T><Button title="Start your wear journal" secondary onPress={()=>router.push('/journal')}/></>}</View>
 {tests.length>0&&<View style={[{gap:14,paddingVertical:18,borderTopWidth:1,borderColor:C.line}]}><T kind="h3">On your sampling list</T><T kind="small">{tests.length} {tests.length===1?'fragrance':'fragrances'} to spend time with before deciding.</T>{tests.slice(0,3).map(l=>{const f=catalog.find(f=>f.id===l.fragranceId)!;return <View key={l.id} style={S.between}><View style={{flex:1,gap:3}}><T style={{fontWeight:'600'}}>{f.name}</T><T kind="small">{f.brand} · {f.concentration}</T></View><Button title={`Test ${f.name}`} small secondary onPress={()=>router.push({pathname:'/sample',params:{id:f.id}})}/></View>;})}</View>}
 </View>;
}
