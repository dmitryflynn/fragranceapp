import React,{useCallback,useEffect,useRef,useState} from 'react';
import {View,Pressable,AccessibilityInfo,ActivityIndicator,useWindowDimensions} from 'react-native';
import {RotateCcw,Droplets,Package,PackageOpen} from 'lucide-react-native';
import Surface,{SurfaceHandle} from './ViewerSurface';
import {BottleArt} from './BottleArt';
import {Fragrance} from '../domain';
import {C,S,T} from '../ui';
function CapIcon({open}:{open:boolean}){const Icon=open?PackageOpen:Package;return <Icon size={18} color={C.ink}/>;}
export default function BottleViewer({fragrance:f,reduced=false}:{fragrance:Fragrance;reduced?:boolean}){
 const {width}=useWindowDimensions();const compact=width<520;
 const [html,setHtml]=useState(''),[ready,setReady]=useState(false),[error,setError]=useState(false),[open,setOpen]=useState(false),[spraying,setSpraying]=useState(false),[loading,setLoading]=useState(false),[systemReduced,setSystemReduced]=useState(false),[moving,setMoving]=useState(false),[mode,setMode]=useState<'art'|'360'>('art');
 const surface=useRef<SurfaceHandle>(null),pendingCap=useRef(false),timers=useRef<ReturnType<typeof setTimeout>[]>([]);
 const hasModel=!!(f.model||f.modelUrl);
 const wait=(fn:()=>void,ms:number)=>{const t=setTimeout(fn,ms);timers.current.push(t);};
 useEffect(()=>{void AccessibilityInfo.isReduceMotionEnabled().then(setSystemReduced);const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',setSystemReduced);return()=>{sub.remove();timers.current.forEach(clearTimeout);};},[]);
 useEffect(()=>{if(ready)surface.current?.send({type:'reduced',value:reduced||systemReduced});},[ready,reduced,systemReduced]);
 useEffect(()=>{if(!html||ready||error)return;const t=setTimeout(()=>{setError(true);setLoading(false);setMode('art');},20000);return()=>clearTimeout(t);},[html,ready,error]);
 const onEvent=useCallback((event:string)=>{if(event==='ready'){setReady(true);setLoading(false);if(pendingCap.current){pendingCap.current=false;surface.current?.send({type:'cap',open:true});setOpen(true);setMoving(true);wait(()=>setMoving(false),700);}}if(event==='error'){setError(true);setLoading(false);setMode('art');}},[]);
 const load=async()=>{setMode('360');if(html&&!error)return;setLoading(true);setError(false);try{const module=await import('../generated/viewer');const remote=f.modelUrl?.startsWith('https://')?f.modelUrl:undefined;const config=JSON.stringify(remote??'').replace(/</g,'\\u003c');setHtml(remote?module.default.replace('window.MODEL_BASE64=',`window.MODEL_URL=${config};window.MODEL_BASE64=`):module.default);}catch{setError(true);setLoading(false);setMode('art');}};
 const toggle=()=>{if(!ready||mode==='art'){pendingCap.current=true;if(ready){setMode('360');setOpen(true);setMoving(true);surface.current?.send({type:'cap',open:true});wait(()=>setMoving(false),700);}else void load();return;}const next=!open;setOpen(next);setMoving(true);surface.current?.send({type:'cap',open:next});wait(()=>setMoving(false),700);};
 const art=()=>{setMode('art');setOpen(false);surface.current?.send({type:'cap',open:false});};
 const spray=()=>{if(!open||moving||spraying||mode!=='360')return;surface.current?.send({type:'spray'});setSpraying(true);wait(()=>setSpraying(false),1100);};
 return <View style={{backgroundColor:C.glass,overflow:'hidden'}}>
 <View style={{height:compact?280:395,position:'relative',backgroundColor:C.glass}}>
 {!!html&&!error&&<View style={{position:'absolute',inset:0,opacity:mode==='360'?1:0}} pointerEvents={mode==='360'?'auto':'none'}><Surface html={html} ref={surface} onEvent={onEvent}/></View>}
 {(mode==='art'||!ready)&&<View style={{position:'absolute',inset:0,alignItems:'center',justifyContent:'center'}}><BottleArt fragrance={f} size={compact?195:235}/></View>}
 <View style={{position:'absolute',top:13,left:13,flexDirection:'row',backgroundColor:C.mist,borderWidth:1,borderColor:'rgba(255,255,255,0.82)',borderRadius:999,padding:4,gap:2}}><Pressable accessibilityRole="button" accessibilityLabel="Show bottle illustration" onPress={art} style={{paddingHorizontal:13,paddingVertical:7,minHeight:44,justifyContent:'center',borderRadius:999,backgroundColor:mode==='art'?C.glassStrong:'transparent'}}><T kind="small" style={{fontSize:11,color:mode==='art'?C.ink:C.muted,fontWeight:'500'}}>Bottle</T></Pressable>{hasModel&&<Pressable accessibilityRole="button" accessibilityLabel="Explore in 3D" onPress={()=>void load()} style={{paddingHorizontal:13,paddingVertical:7,minHeight:44,justifyContent:'center',borderRadius:999,backgroundColor:mode==='360'?C.glassStrong:'transparent'}}><T kind="small" style={{fontSize:11,color:mode==='360'?C.ink:C.muted,fontWeight:'500'}}>360°</T></Pressable>}</View>
 {mode==='360'&&ready&&<Pressable accessibilityRole="button" accessibilityLabel="Reset view" onPress={()=>surface.current?.send({type:'reset'})} style={{position:'absolute',top:16,right:16,width:44,height:44,borderWidth:1,borderColor:'rgba(255,255,255,0.82)',borderRadius:999,backgroundColor:C.glassStrong,alignItems:'center',justifyContent:'center'}}><RotateCcw size={14} color={C.muted}/></Pressable>}
 {loading?<View style={{position:'absolute',bottom:20,alignSelf:'center',backgroundColor:C.glassStrong,borderWidth:1,borderColor:'rgba(255,255,255,0.82)',padding:12,borderRadius:999}}><ActivityIndicator size="small" color={C.muted}/></View>:<View pointerEvents="none" style={{position:'absolute',bottom:16,left:0,right:0,alignItems:'center'}}><T kind="small" style={{fontSize:10,color:C.muted}}>{mode==='360'?'360°':f.model?'100 mL':'Illustration'}</T></View>}
 </View>
 {hasModel&&<View style={{padding:13,borderTopWidth:1,borderTopColor:C.line,flexDirection:'row',gap:9}}><Pressable accessibilityRole="button" accessibilityLabel={open?'Replace cap':'Remove cap'} accessibilityState={{disabled:moving||spraying||loading}} disabled={moving||spraying||loading} onPress={toggle} style={[S.row,{flex:1,justifyContent:'center',backgroundColor:C.mist,padding:12,borderRadius:14,opacity:moving||loading?.5:1}]}><CapIcon open={open}/><T style={{fontSize:12,fontWeight:'600',color:C.ink}}>{open?'Replace cap':'Remove cap'}</T></Pressable><Pressable accessibilityRole="button" accessibilityLabel={spraying?'Spraying…':'Spray'} accessibilityState={{disabled:!open||moving||spraying||mode!=='360'}} disabled={!open||moving||spraying||mode!=='360'} onPress={spray} style={[S.row,{flex:1,justifyContent:'center',backgroundColor:open?C.ink:C.mist,padding:12,borderRadius:14}]}><Droplets size={16} color={open?C.onInk:C.muted}/><T style={{fontSize:12,fontWeight:'600',color:open?C.onInk:C.muted}}>{spraying?'Spraying…':'Spray'}</T></Pressable></View>}
 {error&&<T kind="small" style={{padding:13,textAlign:'center'}}>Interactive view unavailable. The photo and library tools still work.</T>}
 </View>;
}
