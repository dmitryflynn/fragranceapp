import React,{useState} from 'react';
import {View,TextInput,Pressable,ScrollView,useWindowDimensions,Platform} from 'react-native';
import {router} from 'expo-router';
import {Search,ArrowUpRight} from 'lucide-react-native';
import {useApp} from './provider';
import {useLibrary} from './store';
import {Bottle,ListEntry,items} from './domain';
import {BottleArt} from './components/BottleArt';
import {FragranceForm} from './forms';
import Today from './today';
import {Shell,S,T,C,Chip,Button,Empty,display,font,webInputReset,navigationRole} from './ui';
export default function Discover(){
 const {catalog}=useApp();const {state}=useLibrary();const {width}=useWindowDimensions();
 const [query,setQuery]=useState(''),[family,setFamily]=useState('All scents'),[custom,setCustom]=useState(false),[searchFocused,setSearchFocused]=useState(false);
 const results=catalog.filter(f=>(family==='All scents'||f.family===family)&&`${f.name} ${f.brand} ${f.notes.join(' ')} ${f.concentration}`.toLowerCase().includes(query.trim().toLowerCase()));
 const allBottles=items<Bottle>(state,'bottle'),bottles=allBottles.filter(b=>!b.finished),lists=items<ListEntry>(state,'list');
 const featured=catalog.find(f=>f.id==='fabulous');const wide=width>800;
 return <Shell title="Discover" eyebrow="The fragrance index" right={<Button title="Add fragrance" secondary small onPress={()=>setCustom(true)}/>}>
 <View style={[S.row,{backgroundColor:C.glass,borderWidth:1,borderColor:searchFocused?C.accent:'rgba(255,255,255,0.82)',borderRadius:999,paddingHorizontal:18,paddingVertical:3,gap:12,shadowColor:'#6d91b2',shadowOpacity:0.12,shadowRadius:18,shadowOffset:{width:0,height:8}}]}><Search size={20} color={C.ink}/><TextInput accessibilityLabel="Search fragrances, houses or notes" placeholder="Fragrance, house or note" placeholderTextColor={C.muted} value={query} onChangeText={setQuery} onFocus={()=>setSearchFocused(true)} onBlur={()=>setSearchFocused(false)} autoCorrect={false} autoCapitalize="none" returnKeyType="search" style={{flex:1,minWidth:0,paddingVertical:12,fontFamily:font,fontSize:Platform.OS==='web'?16:15,color:C.ink,...webInputReset}}/>{query?<Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={()=>setQuery('')} style={{minHeight:44,justifyContent:'center',paddingLeft:8}}><T kind="small">Clear</T></Pressable>:null}</View>
 {!query&&allBottles.length===0&&<T kind="small" style={{marginTop:12,maxWidth:620}}>New here? Open a fragrance below, then tap Add to collection.</T>}
 {!query&&featured&&<View style={{paddingVertical:24,borderBottomWidth:1,borderColor:C.line,flexDirection:'row',alignItems:'center',gap:wide?48:20}}>
 <Pressable accessibilityRole="button" accessibilityLabel="Explore Fucking Fabulous" onPress={()=>router.push('/fragrance/fabulous')} style={{width:wide?'42%':'43%',height:wide?320:245,alignItems:'center',justifyContent:'center',backgroundColor:C.glass,borderWidth:1,borderColor:'rgba(255,255,255,0.82)',borderRadius:24,overflow:'hidden',shadowColor:'#6d91b2',shadowOpacity:0.14,shadowRadius:22,shadowOffset:{width:0,height:12}}}><BottleArt fragrance={featured} size={wide?200:145}/></Pressable>
 <View style={{flex:1,gap:12}}><T kind="small" style={{fontSize:11,color:C.green,fontWeight:'600'}}>BOTTLE STUDY</T><T kind="small">Tom Ford</T><T style={{fontFamily:display,fontSize:30,lineHeight:36,fontWeight:'500',letterSpacing:-0.7}}>Fucking Fabulous</T><T kind="small">Leather · Eau de parfum</T><Pressable accessibilityRole="button" accessibilityLabel="View featured fragrance" onPress={()=>router.push('/fragrance/fabulous')} style={[S.row,{gap:8,paddingVertical:10,minHeight:44}]}><T style={{fontWeight:'600'}}>Explore bottle</T><ArrowUpRight size={18} color={C.ink}/></Pressable></View>
 </View>}
 {!query&&<View style={{flexDirection:'row',borderBottomWidth:1,borderColor:C.line,paddingVertical:18}}>{[{label:'Bottles',n:bottles.filter(b=>b.format==='bottle').length},{label:'Samples',n:bottles.filter(b=>b.format!=='bottle').length},{label:'Wishlist',n:lists.filter(l=>l.status==='wishlist').length}].map(({label,n},i)=><Pressable key={label} accessibilityRole={navigationRole} accessibilityLabel={`Open ${label.toLowerCase()}`} onPress={()=>label==='Samples'?router.push('/rotation'):router.push({pathname:'/collection',params:{tab:label==='Wishlist'?'Wishlist':'Owned'}})} style={{flex:1,gap:4,paddingLeft:i?18:0,borderLeftWidth:i?1:0,borderColor:C.line}}><T style={{fontSize:24,fontWeight:'600'}}>{n}</T><T kind="small">{label}</T></Pressable>)}</View>}
 <View style={[S.between,{marginTop:28,marginBottom:16}]}><T kind="h2">{query?'Search results':'The index'}</T><T kind="small">{results.length} {results.length===1?'edition':'editions'}</T></View>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6,paddingBottom:18}}>{['All scents',...new Set(catalog.map(f=>f.family).filter(Boolean))].map(v=><Chip key={v} label={v} selected={v===family} onPress={()=>setFamily(v)}/>)}</ScrollView>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:16}}>{results.map(f=><Pressable key={f.id} accessibilityRole={navigationRole} accessibilityLabel={`View ${f.name}, ${f.concentration}`} onPress={()=>router.push(`/fragrance/${f.id}`)} style={({pressed})=>({width:width>950?'23.5%':width>600?'31%':'47.5%',opacity:pressed?.65:1,marginBottom:18})}><View style={{height:wide?235:185,backgroundColor:C.glass,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'rgba(255,255,255,0.82)',borderRadius:18,overflow:'hidden'}}><BottleArt fragrance={f} size={wide?140:108}/></View><View style={{paddingTop:12,gap:4}}><T kind="small" style={{fontSize:11}}>{f.brand}</T><T style={{fontSize:15,lineHeight:21,fontWeight:'600'}}>{f.name}</T><T kind="small">{f.concentration}</T></View></Pressable>)}</View>
 {!results.length&&<Empty title="No matching fragrances" description="Try another name or add a private entry." action={<Button title="Add missing fragrance" onPress={()=>setCustom(true)}/>}/>}
 {!query&&<Today/>}
 {custom&&<FragranceForm onClose={()=>setCustom(false)}/>}
 </Shell>;
}
