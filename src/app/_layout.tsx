import React,{useEffect,useState} from 'react';
import {Platform,View,Text,ActivityIndicator} from 'react-native';
import {useFonts} from 'expo-font';
import {Jost_400Regular} from '@expo-google-fonts/jost/400Regular';
import {Jost_500Medium} from '@expo-google-fonts/jost/500Medium';
import {Jost_600SemiBold} from '@expo-google-fonts/jost/600SemiBold';
import { Stack } from 'expo-router';
import { SafeAreaProvider,SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LibraryProvider } from '../provider';
import { useSystemReducedMotion } from '../motion';
import { useLibrary } from '../store';
import { LoadingState, C } from '../ui';
const jostFaces=[{fontFamily:'Jost',fontDefinitions:[{path:Jost_400Regular,weight:'400'},{path:Jost_500Medium,weight:'500'},{path:Jost_600SemiBold,weight:'600'}]}];
function ReadyGate({children}:{children:React.ReactNode}){
 const {ready}=useLibrary();
 const [minimumElapsed,setMinimumElapsed]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setMinimumElapsed(true),300);return()=>clearTimeout(timer);},[]);
 if(!ready||!minimumElapsed)return <View style={{flex:1,backgroundColor:C.paper}}><View style={{width:'100%',maxWidth:1100,alignSelf:'center',paddingHorizontal:22,paddingTop:72}}><LoadingState/></View></View>;
 return <>{children}</>;
}
export default function Layout(){
 const [fontsLoaded,fontError]=useFonts(jostFaces);
 const reducedMotion=useSystemReducedMotion();
 useEffect(()=>{if(Platform.OS==='web'&&'serviceWorker'in navigator&&!__DEV__)void navigator.serviceWorker.register('/sw.js').catch(()=>{});},[]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof document==='undefined')return;
  const style=document.createElement('style');style.setAttribute('data-scent-ui','');
  style.textContent=':focus-visible{outline:3px solid #1f5bc4 !important;outline-offset:2px !important}#main-content:focus{outline:none !important}@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:0.001ms !important;animation-iteration-count:1 !important;transition-duration:0.001ms !important;scroll-behavior:auto !important}}';
  document.head.appendChild(style);return()=>style.remove();
 },[]);
 if(!fontsLoaded&&!fontError)return <View accessibilityLabel="Loading Scent Library" accessibilityRole="progressbar" accessibilityLiveRegion="polite" style={{flex:1,backgroundColor:'#e9f0f7',alignItems:'center',justifyContent:'center',gap:14}}><ActivityIndicator color="#4f7cf7"/><Text style={{color:'#4b6072',fontSize:15}}>Loading Scent Library…</Text></View>;
 return <SafeAreaProvider><SafeAreaView style={{flex:1,backgroundColor:'#e9f0f7'}} edges={['top','bottom']}><LibraryProvider><StatusBar style="dark"/><ReadyGate><Stack screenOptions={{headerShown:false,animation:reducedMotion?'none':'fade'}}/></ReadyGate></LibraryProvider></SafeAreaView></SafeAreaProvider>;}
