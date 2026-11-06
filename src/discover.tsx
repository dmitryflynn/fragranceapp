import React,{useState} from 'react';
import {View,TextInput,Pressable,ScrollView,useWindowDimensions} from 'react-native';
import {router} from 'expo-router';
import {Search,ArrowUpRight,Plus} from 'lucide-react-native';
import {useApp} from './provider';
import {useLibrary} from './store';
import {Bottle,ListEntry,items} from './domain';
import {BottleArt} from './components/BottleArt';
import {FragranceForm} from './forms';
import Today from './today';
import {Shell,S,T,C,Chip,Button,Empty} from './ui';
export default function Discover(){
 const {catalog}=useApp();const {state}=useLibrary();const {width}=useWindowDimensions();
 const [query,setQuery]=useState(''),[family,setFamily]=useState('All scents'),[custom,setCustom]=useState(false);
 const results=catalog.filter(f=>(family==='All scents'||f.family===family)&&`${f.name} ${f.brand} ${f.notes.join(' ')} ${f.concentration}`.toLowerCase().includes(query.trim().toLowerCase()));
 const bottles=items<Bottle>(state,'bottle').filter(b=>!b.finished),lists=items<ListEntry>(state,'list');
 const featured=catalog.find(f=>f.id==='fabulous');const wide=width>800;
 return <Shell title="Discover" eyebrow="The fragrance index" right={<Pressable accessibilityRole="button" accessibilityLabel="Add a private fragrance" onPress={()=>setCustom(true)} style={{padding:10}}><Plus size={22} color={C.ink}/></Pressable>}>
 <View style={[S.row,{borderBottomWidth:1,borderColor:C.ink,paddingBottom:9,gap:12}]}><Search size={20} color={C.ink}/><TextInput accessibilityLabel="Search fragrances, houses or notes" placeholder="Fragrance, house or note" placeholderTextColor={C.muted} value={query} onChangeText={setQuery} style={{flex:1,minWidth:0,paddingVertical:12,fontSize:16,color:C.ink}}/>{query?<Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={()=>setQuery('')}><T kind="small">Clear</T></Pressable>:null}</View>
 {!query&&featured&&<View style={{paddingVertical:24,borderBottomWidth:1,borderColor:C.line,flexDirection:'row',alignItems:'center',gap:wide?48:20}}>
 <Pressable accessibilityRole="button" accessibilityLabel="Explore Fucking Fabulous" onPress={()=>router.push('/fragrance/fabulous')} style={{width:wide?'42%':'43%',height:wide?320:245,alignItems:'center',justifyContent:'center',backgroundColor:C.white}}><BottleArt fragrance={featured} size={wide?200:145}/></Pressable>
 <View style={{flex:1,gap:12}}><T kind="small" style={{fontSize:11,color:C.green,fontWeight:'600'}}>BOTTLE STUDY</T><T kind="small">Tom Ford</T><T style={{fontSize:25,lineHeight:31,fontWeight:'600'}}>Fucking Fabulous</T><T kind="small">Leather · Eau de parfum</T><Pressable accessibilityRole="button" accessibilityLabel="View featured fragrance" onPress={()=>router.push('/fragrance/fabulous')} style={[S.row,{gap:8,paddingVertical:10}]}><T style={{fontWeight:'600'}}>Explore bottle</T><ArrowUpRight size={18} color={C.ink}/></Pressable></View>
 </View>}
 {!query&&<View style={{flexDirection:'row',borderBottomWidth:1,borderColor:C.line,paddingVertical:18}}>{[{label:'Bottles',n:bottles.filter(b=>b.format==='bottle').length},{label:'Samples',n:bottles.filter(b=>b.format!=='bottle').length},{label:'Wishlist',n:lists.filter(l=>l.status==='wishlist').length}].map(({label,n},i)=><Pressable key={label} accessibilityRole="link" accessibilityLabel={`Open ${label.toLowerCase()}`} onPress={()=>router.push({pathname:'/collection',params:{tab:label==='Wishlist'?'Wishlist':'Owned'}})} style={{flex:1,gap:4,paddingLeft:i?18:0,borderLeftWidth:i?1:0,borderColor:C.line}}><T style={{fontSize:24,fontWeight:'600'}}>{n}</T><T kind="small">{label}</T></Pressable>)}</View>}
 <View style={[S.between,{marginTop:28,marginBottom:16}]}><T kind="h2">{query?'Search results':'The index'}</T><T kind="small">{results.length} editions</T></View>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:6,paddingBottom:18}}>{['All scents',...new Set(catalog.map(f=>f.family))].map(v=><Chip key={v} label={v} selected={v===family} onPress={()=>setFamily(v)}/>)}</ScrollView>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:16}}>{results.map(f=><Pressable key={f.id} accessibilityRole="link" accessibilityLabel={`View ${f.name}, ${f.concentration}`} onPress={()=>router.push(`/fragrance/${f.id}`)} style={({pressed})=>({width:width>950?'23.5%':width>600?'31%':'47.5%',opacity:pressed?.65:1,marginBottom:18})}><View style={{height:wide?235:185,backgroundColor:C.white,alignItems:'center',justifyContent:'center',borderBottomWidth:1,borderColor:C.line}}><BottleArt fragrance={f} size={wide?140:108}/></View><View style={{paddingTop:12,gap:4}}><T kind="small" style={{fontSize:11}}>{f.brand}</T><T style={{fontSize:15,lineHeight:21,fontWeight:'600'}}>{f.name}</T><T kind="small">{f.concentration}</T></View></Pressable>)}</View>
 {!results.length&&<Empty title="No matching fragrances" description="Try another name or add a private entry." action={<Button title="Add missing fragrance" onPress={()=>setCustom(true)}/>}/>}
 {!query&&<Today/>}
 {custom&&<FragranceForm onClose={()=>setCustom(false)}/>}
 </Shell>;
}
