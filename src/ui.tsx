import React,{useEffect,useRef,useState} from 'react';
import { View, Text, Pressable, TextInput, ScrollView, StyleSheet, useWindowDimensions, Modal, Platform,AccessibilityInfo,KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import { BookOpen, Compass, Layers3, NotebookPen, UserRound, ArrowLeft, X, FlaskConical, Eye, EyeOff } from 'lucide-react-native';
import { useApp } from './provider';
import { useLibrary } from './store';
import { useSystemReducedMotion } from './motion';

export const C={
 paper:'#e9f0f7', white:'rgba(255,255,255,0.50)', ink:'#101a24', muted:'#3f5263',
 line:'rgba(70,99,125,0.20)', mist:'rgba(210,231,246,0.54)', green:'#115c65',
 gold:'#4f3fa5', error:'#93253f', accent:'#4f7cf7',
 glass:'rgba(255,255,255,0.34)', glassStrong:'rgba(255,255,255,0.66)',
 sheet:'rgba(246,251,255,0.94)', onInk:'#ffffff',
};
const glassEdge='rgba(255,255,255,0.82)';
const glassBlur=Platform.OS==='web'?({backdropFilter:'blur(22px) saturate(150%)',WebkitBackdropFilter:'blur(22px) saturate(150%)'} as any):{};
export const webInputReset=Platform.OS==='web'?({outlineStyle:'none'} as any):{};
export const font='Jost';
export const fontStrong='Jost';
export const display='Jost';
export const navigationRole: 'link'|'button' = Platform.OS === 'web' ? 'link' : 'button';
export const S=StyleSheet.create({
 page:{flex:1,backgroundColor:C.paper,overflow:'hidden'},wrap:{width:'100%',maxWidth:1100,alignSelf:'center',paddingHorizontal:22,paddingBottom:120},
 row:{flexDirection:'row',alignItems:'center',gap:12},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
 title:{fontFamily:display,fontSize:36,lineHeight:42,fontWeight:'500',color:C.ink,letterSpacing:-1.1},
 h2:{fontFamily:display,fontSize:23,lineHeight:30,fontWeight:'500',letterSpacing:-0.5,color:C.ink},
 metric:{fontFamily:display,fontSize:24,lineHeight:30,fontWeight:'500',letterSpacing:-0.6,color:C.ink},
 h3:{fontFamily:fontStrong,fontSize:15,lineHeight:21,fontWeight:'600',letterSpacing:0.1,color:C.ink},
 label:{fontFamily:fontStrong,fontSize:13,lineHeight:18,fontWeight:'600',letterSpacing:0.1,color:C.ink},
 text:{fontFamily:font,fontSize:14,lineHeight:22,letterSpacing:0.1,color:C.ink},
 small:{fontFamily:font,fontSize:12,lineHeight:18,letterSpacing:0.1,color:C.muted},
 eyebrow:{fontFamily:fontStrong,fontSize:9.5,letterSpacing:2,fontWeight:'600',textTransform:'uppercase',color:C.muted},
 section:{marginTop:28,gap:13},
 card:{backgroundColor:C.glass,borderRadius:20,padding:20,borderWidth:1,borderColor:glassEdge,gap:13,
  shadowColor:'#6d91b2',shadowOpacity:0.16,shadowRadius:24,shadowOffset:{width:0,height:12},elevation:4,...glassBlur},
 input:{fontFamily:font,borderWidth:1,borderColor:'rgba(255,255,255,0.88)',borderRadius:14,paddingHorizontal:15,paddingVertical:13,fontSize:Platform.OS==='web'?16:14,color:C.ink,backgroundColor:C.glassStrong,minHeight:48,...webInputReset},
 rule:{height:1,backgroundColor:C.line},chips:{flexDirection:'row',gap:8,flexWrap:'wrap'},grid:{flexDirection:'row',flexWrap:'wrap',gap:18},
 button:{borderRadius:999,paddingVertical:13,paddingHorizontal:18,minHeight:46,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8},
 orb:{position:'absolute',width:440,height:440,borderRadius:220,opacity:0.52},
});
export const T=React.forwardRef<any,any>(function T({children,kind='text',style,...rest},ref){const level=kind==='title'?1:kind==='h2'?2:kind==='h3'?3:undefined;return <Text ref={ref} {...rest} accessibilityRole={level?'header':undefined} aria-level={level} style={[S[kind as keyof typeof S] as any,style]}>{children}</Text>;});
export function Button({title,onPress,secondary=false,disabled=false,small=false,icon,destructive=false}: {title:string;onPress:()=>void;secondary?:boolean;disabled?:boolean;small?:boolean;icon?:React.ReactNode;destructive?:boolean}){
 const light=secondary||destructive;
 return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[S.button,{backgroundColor:destructive?'rgba(177,61,87,0.10)':secondary?C.glassStrong:C.ink,borderWidth:1,borderColor:destructive?'rgba(177,61,87,0.45)':secondary?glassEdge:C.ink,opacity:disabled?.6:pressed?.78:1,paddingVertical:small?9:13,shadowColor:light?'transparent':'#3a5876',shadowOpacity:light?0:0.2,shadowRadius:16,shadowOffset:{width:0,height:8},elevation:light?0:3}]}>{icon}<Text style={{fontFamily:fontStrong,color:destructive?C.error:secondary?C.ink:C.onInk,fontSize:small?12:14,fontWeight:'600',letterSpacing:0.1}}>{title}</Text></Pressable>;
}
export function Chip({label,selected,onPress,accessibilityLabel}: {label:string;selected?:boolean;onPress?:()=>void;accessibilityLabel?:string}){
 return <Pressable accessibilityRole={onPress?'button':undefined} accessibilityLabel={accessibilityLabel} accessibilityState={{selected}} onPress={onPress} disabled={!onPress} style={{paddingHorizontal:15,paddingVertical:9,minHeight:44,justifyContent:'center',borderRadius:999,borderWidth:1,borderColor:selected?C.ink:glassEdge,backgroundColor:selected?C.ink:C.glass}}><Text style={{fontFamily:selected?fontStrong:font,fontSize:12,fontWeight:selected?'600':'400',letterSpacing:0.1,color:selected?C.onInk:C.muted}}>{label}</Text></Pressable>;
}
export function Input({label,value,onChangeText,placeholder='',multiline=false,numeric=false,secure=false,error,autoComplete,textContentType,keyboardType,returnKeyType,autoCapitalize}: {label:string;value:string;onChangeText:(s:string)=>void;placeholder?:string;multiline?:boolean;numeric?:boolean;secure?:boolean;error?:string;autoComplete?:any;textContentType?:any;keyboardType?:any;returnKeyType?:any;autoCapitalize?:any}){
 const [focused,setFocused]=useState(false),[revealed,setRevealed]=useState(false);
 return <View style={{gap:8}}><T kind="small" style={{fontWeight:'600'}}>{label}</T><View style={{justifyContent:'center'}}><TextInput accessibilityLabel={label} {...(Platform.OS==='web'&&error?({'aria-invalid':true} as any):{})} style={[S.input,focused&&{borderColor:error?C.error:C.accent,borderWidth:2},!!error&&{borderColor:C.error},multiline&&{minHeight:100,textAlignVertical:'top'},secure&&{paddingRight:54}]} value={value} onChangeText={onChangeText} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} placeholder={placeholder} placeholderTextColor={C.muted} multiline={multiline} keyboardType={keyboardType??(numeric?'decimal-pad':'default')} secureTextEntry={secure&&!revealed} autoCapitalize={autoCapitalize??(secure||label.toLowerCase().includes('email')?'none':'sentences')} autoComplete={autoComplete} textContentType={textContentType} returnKeyType={returnKeyType}/>{secure&&<Pressable accessibilityRole="button" accessibilityLabel={revealed?'Hide password':'Show password'} onPress={()=>setRevealed(v=>!v)} style={{position:'absolute',right:2,top:0,bottom:0,width:48,alignItems:'center',justifyContent:'center'}}>{revealed?<EyeOff size={18} color={C.muted}/>:<Eye size={18} color={C.muted}/>}</Pressable>}</View>{error?<FieldError message={error}/>:null}</View>;
}
export function Dialog({title,visible,onClose,children}:{title:string;visible:boolean;onClose:()=>void;children:React.ReactNode}){
 const {width}=useWindowDimensions();const desktop=width>600;const insets=useSafeAreaInsets();const reducedMotion=useSystemReducedMotion();
 const titleRef=useRef<any>(null),panelRef=useRef<any>(null),focusTimer=useRef<ReturnType<typeof setTimeout>|null>(null),returnFocus=useRef<any>(null),lastOutside=useRef<any>(null);
 useEffect(()=>()=>{if(focusTimer.current)clearTimeout(focusTimer.current);},[]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof document==='undefined')return;
  const onFocus=(event:any)=>{const target=event.target;if(target&&(!panelRef.current||!panelRef.current.contains?.(target)))lastOutside.current=target;};
  document.addEventListener('focusin',onFocus);
  return()=>document.removeEventListener('focusin',onFocus);
 },[]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof document==='undefined')return;
  if(visible){
   const active=document.activeElement;
   const target=active&&active!==document.body&&(!panelRef.current||!panelRef.current.contains?.(active))?active:lastOutside.current;
   if(target)returnFocus.current=target;
   focusTimer.current=setTimeout(()=>{titleRef.current?.focus?.();},80);
  }else{
   const target=returnFocus.current;
   focusTimer.current=setTimeout(()=>{target?.focus?.();returnFocus.current=null;},80);
  }
 },[visible]);
 useEffect(()=>{
  if(Platform.OS!=='web'||!visible||typeof document==='undefined')return;
  const focusable=()=>{
   const node=panelRef.current;if(!node)return [];
   return [...node.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter((el:any)=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden';});
  };
  const onKey=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose();return;}
   if(event.key!=='Tab')return;
   const node=panelRef.current;if(!node)return;
   const items:any[]=focusable();if(!items.length){event.preventDefault();node.focus?.();return;}
   const first=items[0],last=items[items.length-1],active=document.activeElement;
   if(!active||!node.contains(active)){event.preventDefault();first.focus();return;}
   if(!items.includes(active)){event.preventDefault();(event.shiftKey?last:first).focus();return;}
   if(event.shiftKey&&active===first){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&active===last){event.preventDefault();first.focus();}
  };
  document.addEventListener('keydown',onKey,true);
  return()=>document.removeEventListener('keydown',onKey,true);
 },[visible,onClose]);
 const onShow=()=>{if(Platform.OS==='web')return;focusTimer.current=setTimeout(()=>{if(titleRef.current)AccessibilityInfo.sendAccessibilityEvent(titleRef.current,'focus');},250);};
 return <Modal visible={visible} transparent animationType={reducedMotion?'none':'fade'} onRequestClose={onClose} onShow={onShow} accessibilityLabel={title}><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} style={{flex:1}}><View accessibilityViewIsModal onAccessibilityEscape={onClose} style={{flex:1,backgroundColor:'rgba(20,35,50,0.32)',justifyContent:desktop?'center':'flex-end',padding:desktop?24:0,...(Platform.OS==='web'?{backdropFilter:'blur(8px)',WebkitBackdropFilter:'blur(8px)'} as any:{})}}><View ref={panelRef} {...(Platform.OS==='web'?({tabIndex:-1} as any):{})} style={{maxWidth:560,width:'100%',maxHeight:'92%',alignSelf:'center',backgroundColor:C.sheet,borderWidth:1,borderColor:glassEdge,borderTopLeftRadius:28,borderTopRightRadius:28,borderBottomLeftRadius:desktop?28:0,borderBottomRightRadius:desktop?28:0,padding:24,paddingBottom:24+(desktop?0:insets.bottom),shadowColor:'#3e5c78',shadowOpacity:0.24,shadowRadius:40,shadowOffset:{width:0,height:20},elevation:8}}>{!desktop&&<View style={{width:36,height:4,borderRadius:2,backgroundColor:C.line,alignSelf:'center',marginBottom:22}}/>}<View style={[S.between,{marginBottom:22}]}><T ref={titleRef} {...(Platform.OS==='web'?({tabIndex:-1} as any):{accessible:true})} kind="h2">{title}</T><Pressable accessibilityRole="button" accessibilityLabel="Close dialog" onPress={onClose} style={{width:44,height:44,padding:0,backgroundColor:C.mist,borderWidth:1,borderColor:glassEdge,borderRadius:999,alignItems:'center',justifyContent:'center'}}><X size={16} color={C.muted}/></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS==='ios'?'interactive':'on-drag'} contentContainerStyle={{gap:16,paddingBottom:desktop?10:30}}>{children}</ScrollView></View></View></KeyboardAvoidingView></Modal>;
}
export function FieldError({message}:{message:string}){
 useEffect(()=>{if(message&&Platform.OS==='ios')AccessibilityInfo.announceForAccessibilityWithOptions(message,{queue:true});},[message]);
 return message?<T accessibilityLiveRegion="assertive" style={{color:C.error}}>{message}</T>:null;
}
export function Empty({title,description,action}:{title:string;description:string;action?:React.ReactNode}){return <View style={[S.card,{alignItems:'center',paddingVertical:42}]}><View style={{width:54,height:54,borderRadius:27,backgroundColor:C.mist,borderWidth:1,borderColor:glassEdge,alignItems:'center',justifyContent:'center'}}><FlaskConical size={25} color={C.accent}/></View><T kind="h2">{title}</T><T kind="small" style={{textAlign:'center',maxWidth:360}}>{description}</T>{action}</View>;}
export function LoadingState({label='Loading your library'}:{label?:string}){
 return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite" style={{gap:14,paddingTop:6}}><T kind="small">{label}…</T>{[0,1,2].map(i=><View key={i} style={[S.card,{gap:12}]}><View style={{height:10,width:'26%',borderRadius:6,backgroundColor:C.line}}/><View style={{height:16,width:i===1?'62%':'78%',borderRadius:6,backgroundColor:C.line}}/><View style={{height:10,width:'42%',borderRadius:6,backgroundColor:C.line}}/></View>)}</View>;
}
function SkipLink(){
 const [shown,setShown]=useState(false);
 if(Platform.OS!=='web'||typeof document==='undefined')return null;
 return React.createElement('a',{
  href:'#main-content',
  onFocus:()=>setShown(true),onBlur:()=>setShown(false),
  onClick:(event:any)=>{event.preventDefault();const target=document.getElementById('main-content');if(!target)return;target.focus();target.scrollIntoView({block:'start'});setShown(false);},
  style:{position:'absolute',left:12,top:shown?10:-90,zIndex:200,minHeight:44,display:'inline-flex',alignItems:'center',padding:'0 18px',borderRadius:999,backgroundColor:C.ink,color:C.onInk,fontFamily:font,fontSize:14,fontWeight:'600',textDecoration:'none',boxShadow:'0 8px 24px rgba(36,61,85,0.28)'},
 } as any,'Skip to content');
}
function useOnlineStatus(){
 const [online,setOnline]=useState(true);
 const read=()=>Platform.OS==='web'&&typeof navigator!=='undefined'?navigator.onLine:true;
 const recheck=()=>{const next=read();setOnline(next);return next;};
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof navigator==='undefined')return;
  const update=()=>setOnline(navigator.onLine);
  update();window.addEventListener('online',update);window.addEventListener('offline',update);
  return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
 },[]);
 return {online,recheck};
}
const nav=[['/','Discover',Compass],['/collection','Collection',Layers3],['/journal','Journal',NotebookPen],['/brands','Houses',BookOpen],['/profile','You',UserRound]] as const;
export function Shell({children,title,eyebrow,back=false,right}: {children:React.ReactNode;title:string;eyebrow?:string;back?:boolean;right?:React.ReactNode}){
 const {width}=useWindowDimensions();const wide=width>800;const web=Platform.OS==='web';const path=usePathname();const {message,syncStatus,notice,sync}=useApp();const {ready,error}=useLibrary();const titleRef=useRef<any>(null);const {online,recheck}=useOnlineStatus();const [stillOffline,setStillOffline]=useState(false);
 useEffect(()=>{if(web)return;const timer=setTimeout(()=>{if(titleRef.current)AccessibilityInfo.sendAccessibilityEvent(titleRef.current,'focus');},450);return()=>clearTimeout(timer);},[path,web]);
 useEffect(()=>{if(message&&Platform.OS==='ios')AccessibilityInfo.announceForAccessibilityWithOptions(message,{queue:true});},[message]);
 const navItem=([href,label,Icon]:typeof nav[number])=>{const active=path===href;return <Pressable key={href} accessibilityRole={web?'link':'tab'} accessibilityState={web?undefined:{selected:active}} accessibilityLabel={label} {...(web?({ 'aria-current': active ? 'page' : undefined } as any):{})} onPress={()=>router.push(href)} style={{alignItems:'center',justifyContent:'center',flexDirection:wide?'row':'column',gap:wide?8:4,paddingHorizontal:wide?15:9,paddingVertical:9,backgroundColor:active?C.white:'transparent',borderWidth:1,borderColor:active?glassEdge:'transparent',borderRadius:16,minHeight:44,minWidth:wide?0:57}}><Icon color={active?C.ink:C.muted} size={20} strokeWidth={active?2.2:1.7}/><Text style={{fontFamily:active?fontStrong:font,fontSize:wide?12:10,color:active?C.ink:C.muted,fontWeight:active?'600':'500',letterSpacing:0.1}}>{label}</Text></Pressable>;};
 const simpleTitle=({'Your collection.':'Collection','The scent journal.':'Journal','The houses.':'Houses','Your own little world.':'Profile','A world worth exploring.':'Discover','Know your collection.':'Insights','Give it a little time.':'Sample test','Find your differences.':'Compare','Sample rotation.':'Sample rotation'} as Record<string,string>)[title]??title;
 useEffect(()=>{if(Platform.OS==='web'&&typeof document!=='undefined')document.title=`${simpleTitle} · Scent Library`;},[simpleTitle]);
 return <View style={S.page}>
 <SkipLink/>
 <View pointerEvents="none" style={StyleSheet.absoluteFill}>
  <View style={[S.orb,{top:-160,left:-120,backgroundColor:'#9ac9ff'}]}/>
  <View style={[S.orb,{top:180,right:-180,backgroundColor:'#c7b7ff',opacity:0.4}]}/>
  <View style={[S.orb,{top:'24%',left:'24%',width:640,height:640,borderRadius:320,backgroundColor:'#9dc8ff',opacity:0.22}]}/>
  <View style={[S.orb,{bottom:-160,left:'18%',backgroundColor:'#a5efdd',opacity:0.34}]}/>
 </View>
 {wide&&<View style={{height:80,paddingHorizontal:22,backgroundColor:'rgba(248,252,255,0.38)',borderBottomWidth:1,borderColor:glassEdge,shadowColor:'#6d91b2',shadowOpacity:0.12,shadowRadius:22,shadowOffset:{width:0,height:8},...glassBlur}}><View style={{width:'100%',maxWidth:1100,alignSelf:'center',flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Pressable accessibilityRole={navigationRole} accessibilityLabel="Scent Library home" onPress={()=>router.push('/')} style={{minHeight:44,justifyContent:'center'}}><View style={[S.row,{gap:9}]}><View style={{width:9,height:9,borderRadius:9,backgroundColor:C.accent,shadowColor:C.accent,shadowOpacity:0.45,shadowRadius:10,shadowOffset:{width:0,height:0}}}/><T style={{fontFamily:display,fontSize:21,fontWeight:'500',letterSpacing:-0.7,color:C.ink}}>scent library</T></View></Pressable><View accessibilityRole={web?undefined:'tablist'} style={S.row}>{nav.map(navItem)}</View></View></View>}
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1}}><View style={S.wrap} nativeID="main-content" {...(web?({tabIndex:-1,role:'main'} as any):{})}>
 {!online&&<View accessibilityLiveRegion="polite" style={[S.card,{backgroundColor:C.mist,gap:10,marginTop:12}]}><T kind="h3">You're offline</T><T kind="small">{stillOffline?'Still offline. Changes are saved on this device.':'Your library is saved on this device. Anything you change now stays here and syncs when you are back online.'}</T><Button title="Check again" secondary small onPress={()=>setStillOffline(!recheck())}/></View>}
 {online&&syncStatus.includes('paused')&&<View accessibilityLiveRegion="polite" style={[S.card,{backgroundColor:C.mist,gap:10,marginTop:12}]}><T kind="h3">Cloud sync paused</T><T kind="small">Changes are saved on this device. Retry when your connection is back.</T><Button title="Retry sync" secondary small onPress={()=>void sync()}/></View>}
 <View style={{paddingTop:wide?32:24,paddingBottom:20,gap:8}}>{back&&<Pressable accessibilityRole="button" accessibilityLabel="Back" style={[S.row,{marginBottom:12,minHeight:44}]} onPress={()=>router.canGoBack()?router.back():router.replace('/')}><View style={{width:32,height:32,borderRadius:999,backgroundColor:C.glass,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:glassEdge}}><ArrowLeft size={18} color={C.ink}/></View><T kind="small">{path.startsWith('/fragrance/')?'Discover':'Back'}</T></Pressable>}<View style={S.between}><T ref={titleRef} {...(web?{}:{accessible:true})} kind="title" style={{flex:1,fontSize:wide?34:30}}>{simpleTitle}</T>{right??(path!=='/profile'?<Pressable accessibilityRole={navigationRole} accessibilityLabel="Open profile" onPress={()=>router.push('/profile')} style={{width:44,height:44,backgroundColor:C.glass,borderWidth:1,borderColor:glassEdge,borderRadius:14,alignItems:'center',justifyContent:'center'}}><UserRound color={C.ink} size={18}/></Pressable>:null)}</View>{eyebrow&&<T kind="small">{path.startsWith('/fragrance/')?eyebrow:path==='/'?'Find your next fragrance':path==='/collection'?'Your bottles, samples and discoveries':path==='/journal'?'Your personal wear history':path==='/brands'?'Explore by fragrance house':path==='/rotation'?'Samples and decants, oldest first':'Scent Library'}</T>}</View>
 {!ready?<LoadingState/>:error&&path!=='/profile'?<View style={S.card}><T style={{color:C.error}}>{error}</T><Button title="Open backup tools" onPress={()=>router.push('/profile')}/></View>:children}
 <View style={{marginTop:35,paddingTop:12,alignItems:'center'}}><T kind="small" style={{fontSize:10,color:C.muted}}>{syncStatus} · Private collection</T></View>
 </View></ScrollView>
 {!wide&&<View nativeID="primary-navigation" style={{position:'absolute',bottom:8,left:10,right:10,backgroundColor:'rgba(248,252,255,0.52)',borderWidth:1,borderColor:glassEdge,padding:8,flexDirection:'row',justifyContent:'space-around',borderRadius:24,shadowColor:'#587a98',shadowOpacity:0.2,shadowRadius:26,shadowOffset:{width:0,height:10},...(Platform.OS==='web'?{backdropFilter:'blur(26px) saturate(160%)',WebkitBackdropFilter:'blur(26px) saturate(160%)'} as any:{})}} accessibilityRole={web?undefined:'tablist'}>{nav.map(navItem)}</View>}
 {!!message&&<View accessibilityLiveRegion="polite" style={{position:'absolute',bottom:wide?24:92,left:24,right:24,maxWidth:650,alignSelf:'center',backgroundColor:'rgba(16,26,36,0.92)',borderWidth:1,borderColor:'rgba(255,255,255,0.18)',paddingLeft:16,paddingRight:6,paddingVertical:6,borderRadius:18,shadowColor:'#243d55',shadowOpacity:0.25,shadowRadius:24,shadowOffset:{width:0,height:10}}}><View style={[S.row,{alignItems:'flex-start'}]}><Text style={{flex:1,fontFamily:font,color:C.onInk,lineHeight:21,paddingVertical:10}}>{message}</Text><Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" onPress={()=>notice('')} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><X size={16} color={C.onInk}/></Pressable></View></View>}
 </View>;
}
