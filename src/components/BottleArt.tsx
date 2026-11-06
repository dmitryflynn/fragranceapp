import React,{useEffect,useState} from 'react';
import {View,Image,ActivityIndicator} from 'react-native';
import {ImageOff} from 'lucide-react-native';
import {Fragrance} from '../domain';
import {T,C} from '../ui';
export function BottleArt({fragrance,size=150}:{fragrance:Fragrance;size?:number}){return <Photo key={fragrance.photo??fragrance.id} fragrance={fragrance} size={size}/>;}
function Photo({fragrance:f,size}:{fragrance:Fragrance;size:number}){
 const [failed,setFailed]=useState(false),[loaded,setLoaded]=useState(false);

 useEffect(()=>{if(loaded)return;const timer=setTimeout(()=>setFailed(true),12000);return()=>clearTimeout(timer);},[f.photo,loaded]);
 const dimensions={width:size,height:size*1.35};
 if(f.photo==='fabulous')return <Image source={require('../../assets/fabulous-photo.png')} resizeMode="contain" accessibilityLabel={`${f.name}, supplied product photograph`} style={dimensions}/>;
 if(f.photo?.startsWith('https://')&&f.photoRights&&!failed)return <View style={dimensions}><Image source={{uri:f.photo}} onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)} resizeMode="contain" accessibilityLabel={`${f.name}, brand product photograph`} style={dimensions}/>{!loaded&&<View style={{position:'absolute',inset:0,alignItems:'center',justifyContent:'center',gap:8}}><ActivityIndicator size="small" color={C.muted}/><T kind="small">Loading photo</T></View>}</View>;
 return <View accessibilityLabel={`${f.name}, photograph unavailable`} style={{...dimensions,alignItems:'center',justifyContent:'center',gap:10}}><ImageOff size={24} color={C.muted}/><T kind="small" style={{fontSize:11,color:C.muted}}>Photo unavailable</T></View>;
}
