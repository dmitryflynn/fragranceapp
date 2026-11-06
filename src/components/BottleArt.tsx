import React,{useState} from 'react';
import {View,Image} from 'react-native';
import {Fragrance} from '../domain';
import {T,C} from '../ui';
export function BottleArt({fragrance:f,size=150}:{fragrance:Fragrance;size?:number}){
 const [failed,setFailed]=useState(false);
 if(f.photo==='fabulous')return <Image source={require('../../assets/fabulous-photo.png')} resizeMode="contain" accessibilityLabel={`${f.name}, supplied product photograph`} style={{width:size,height:size*1.35}}/>;
 if(f.photo?.startsWith('https://')&&f.photoRights&&!failed)return <Image source={{uri:f.photo}} onError={()=>setFailed(true)} resizeMode="contain" accessibilityLabel={`${f.name}, brand product photograph`} style={{width:size,height:size*1.35}}/>;
 return <View accessibilityLabel={`${f.name}, photograph unavailable`} style={{width:size,height:size*1.35,alignItems:'center',justifyContent:'center',gap:10}}><View style={{width:size*.5,height:size*.5,borderRadius:size*.25,backgroundColor:'#eeedf5',alignItems:'center',justifyContent:'center'}}><T style={{fontSize:size*.17,fontWeight:'500',color:'#a4a0b6'}}>{f.brand.split(' ').map(w=>w[0]).slice(0,2).join('')}</T></View><T kind="small" style={{fontSize:10,color:C.muted}}>Photo unavailable</T></View>;
}
