import React,{useState} from 'react';
import Today from './today';
import {View,TextInput,Pressable,ScrollView,useWindowDimensions} from 'react-native';
import {router} from 'expo-router';
import {Search,ChevronRight,Plus,Layers3,FlaskConical,Heart,ArrowUpRight} from 'lucide-react-native';
import {useApp} from './provider';
import {useLibrary} from './store';
import {Bottle,ListEntry,items,recommendations} from './domain';
import {BottleArt} from './components/BottleArt';
import {FragranceForm} from './forms';
import {Shell,S,T,C,Chip,Button,Empty} from './ui';
export default function Discover(){
 const {catalog}=useApp();const {state}=useLibrary();const {width}=useWindowDimensions();
 const [query,setQuery]=useState(''),[family,setFamily]=useState('All scents'),[custom,setCustom]=useState(false);
 const bottles=items<Bottle>(state,'bottle').filter(b=>!b.finished),lists=items<ListEntry>(state,'list');
 const preference=items<any>(state,'preference')[0];
 const results=catalog.filter(f=>(family==='All scents'||f.family===family)&&`${f.name} ${f.brand} ${f.notes.join(' ')} ${f.concentration}`.toLowerCase().includes(query.toLowerCase()));
 const featured=catalog.find(f=>f.id==='fabulous')!;
 const recs=recommendations(state,catalog,preference?.dislikedNotes??[]).filter(r=>r.score>0);
 return <Shell title="Discover" eyebrow="Discover">
 <View style={[S.row,{backgroundColor:'#eaeaf0',borderRadius:15,paddingHorizontal:13,gap:9}]}><Search color='#92929c' size={17}/><TextInput accessibilityLabel="Search fragrances, houses or notes" value={query} onChangeText={setQuery} placeholder="Search fragrances, notes, houses" placeholderTextColor='#92929c' style={{flex:1,fontSize:14,paddingVertical:13,color:C.ink}}/>{query&&<Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={()=>setQuery('')}><T kind="small">Clear</T></Pressable>}</View>
 {!query&&<>
 <View style={{flexDirection:'row',gap:9,marginTop:19}}>{[
  {label:'Bottles',value:bottles.filter(b=>b.format==='bottle').length,Icon:Layers3,color:'#8295dd',bg:'#edf0fb'},
  {label:'Samples',value:bottles.filter(b=>b.format!=='bottle').length,Icon:FlaskConical,color:'#d7ad6b',bg:'#fcf3e3'},
  {label:'Wishlist',value:lists.filter(l=>l.status==='wishlist').length,Icon:Heart,color:'#ba96c7',bg:'#f4ecf8'},
 ].map(({label,value,Icon,color,bg})=><Pressable key={label} accessibilityRole="link" accessibilityLabel={`Open ${label.toLowerCase()}`} onPress={()=>router.push({pathname:'/collection',params:{tab:label==='Wishlist'?'Wishlist':'Owned'}})} style={[S.card,{flex:1,padding:14,gap:9}]}><View style={{width:32,height:32,borderRadius:16,backgroundColor:bg,alignItems:'center',justifyContent:'center'}}><Icon size={16} color={color} strokeWidth={1.8}/></View><T style={{fontSize:27,fontWeight:'600',lineHeight:31,letterSpacing:-.7}}>{value}</T><T kind="small" style={{fontSize:11}}>{label}</T></Pressable>)}</View>
 <View style={[S.between,{marginTop:26,marginBottom:12}]}><T kind="h2">In focus</T><T kind="small">Bottle explorer</T></View>
 <Pressable accessibilityRole="button" accessibilityLabel="Explore Fucking Fabulous" onPress={()=>router.push('/fragrance/fabulous')} style={[S.card,{flexDirection:'row',padding:20,gap:20,alignItems:'center',minHeight:210}]}><View style={{width:100,alignItems:'center'}}><BottleArt fragrance={featured} size={95}/></View><View style={{flex:1,gap:9}}><T kind="small" style={{fontSize:10,fontWeight:'600',letterSpacing:.7}}>TOM FORD</T><T style={{fontSize:22,fontWeight:'600',lineHeight:26,letterSpacing:-.6}}>Fucking Fabulous</T><T kind="small">Leather · Eau de parfum</T><View style={[S.row,{marginTop:8,gap:6}]}><View style={{width:6,height:6,borderRadius:3,backgroundColor:C.green}}/><T kind="small" style={{fontSize:11,color:C.green}}>Interactive bottle</T><ArrowUpRight size={14} color={C.green}/></View></View></Pressable>
 </>}
 {!query&&<Today/>}
 <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginTop:21,marginHorizontal:-20}} contentContainerStyle={{paddingHorizontal:20,gap:7,paddingBottom:3}}>{['All scents',...new Set(catalog.map(f=>f.family))].map(v=><Chip key={v} label={v} selected={v===family} onPress={()=>setFamily(v)}/>)}</ScrollView>
 <View style={[S.between,{marginTop:24,marginBottom:14}]}><T kind="h2">{query?'Search results':'Fragrances'}</T><T kind="small">{results.length} editions</T></View>
 <View style={[S.grid,{gap:12}]}>{results.map(f=><Pressable key={f.id} accessibilityRole="link" accessibilityLabel={`View ${f.name}, ${f.concentration}`} onPress={()=>router.push(`/fragrance/${f.id}`)} style={{width:width>950?'23.9%':width>600?'31.9%':'48%',backgroundColor:C.white,borderRadius:20,padding:14,marginBottom:1}}><View style={{height:172,alignItems:'center',justifyContent:'center'}}><BottleArt fragrance={f} size={115}/></View><View style={{gap:4,paddingTop:8}}><T kind="small" numberOfLines={1} style={{fontSize:10}}>{f.brand}</T><T style={{fontSize:14,fontWeight:'600',lineHeight:19,letterSpacing:-.2}}>{f.name}</T><T kind="small" style={{fontSize:10}}>{f.concentration}</T></View></Pressable>)}</View>
 {!results.length&&<Empty title="No matching fragrances" description="Try another name or add a private entry." action={<Button title="Add missing fragrance" onPress={()=>setCustom(true)}/>}/>}
 {recs.length>0&&!query&&<View style={S.section}><T kind="h2">Based on your taste</T>{recs.slice(0,2).map(r=><Pressable key={r.fragrance.id} onPress={()=>router.push(`/fragrance/${r.fragrance.id}`)} style={[S.card,S.row]}><BottleArt fragrance={r.fragrance} size={53}/><View style={{flex:1,gap:5}}><T kind="h3">{r.fragrance.name}</T><T kind="small">{r.reason}</T></View><ChevronRight size={18} color={C.muted}/></Pressable>)}</View>}
 <Pressable accessibilityRole="button" accessibilityLabel="Add a private fragrance" onPress={()=>setCustom(true)} style={[S.card,S.row,{marginTop:20,padding:16}]}><View style={{width:34,height:34,borderRadius:17,backgroundColor:C.mist,alignItems:'center',justifyContent:'center'}}><Plus size={17} color={C.muted}/></View><View style={{flex:1}}><T kind="h3" style={{fontSize:13}}>Missing a fragrance?</T><T kind="small" style={{fontSize:11}}>Add it to your private library</T></View><ChevronRight size={17} color={C.muted}/></Pressable>
 {custom&&<FragranceForm onClose={()=>setCustom(false)}/>}
 </Shell>;
}
