import React,{useState} from 'react';
import {View,Pressable,useWindowDimensions} from 'react-native';
import {router} from 'expo-router';
import {LockKeyhole} from 'lucide-react-native';
import {useApp} from './provider';
import {useLibrary} from './store';
import {Fragrance} from './domain';
import {RotationEntry,sampleRotation} from './rotation';
import {BottleArt} from './components/BottleArt';
import {BottleForm,WearForm} from './forms';
import {Button,Chip,Empty,Shell,S,T,C,navigationRole} from './ui';

const formatLabel = (entry: RotationEntry) => entry.bottle.format === 'decant' ? 'Decant' : 'Sample';
const FREE_ROTATION_LIMIT = 2;

function Spotlight({entry,kicker,primary,onPrimary,secondary,onSecondary}: {
  entry: RotationEntry;
  kicker: string;
  primary?: string;
  onPrimary?: () => void;
  secondary?: string;
  onSecondary?: () => void;
}) {
  const f = entry.fragrance;
  return <View style={[S.card,{flex:1,minWidth:280,backgroundColor:C.mist}]}>
    <T kind="eyebrow">{kicker}</T>
    <View style={S.row}>
      {f && <BottleArt fragrance={f} size={86}/>}
      <View style={{flex:1,gap:3}}>
        <T kind="h2" style={{fontSize:23}}>{f?.name ?? 'Private fragrance'}</T>
        <T kind="small">{f?.brand ?? 'House not recorded'}</T>
        <T kind="small">{entry.ageLabel} · {entry.bottle.remaining}% remaining</T>
      </View>
    </View>
    <T>{entry.reason}</T>
    {f && <View style={S.row}>
      {primary && onPrimary && <Button title={primary} onPress={onPrimary}/>}
      {secondary && onSecondary && <Button title={secondary} secondary onPress={onSecondary}/>}
    </View>}
  </View>;
}

function RotationCard({entry,onEdit,onWear}:{entry:RotationEntry;onEdit:()=>void;onWear:()=>void}) {
  const f = entry.fragrance;
  return <View style={[S.card,{flex:1,minWidth:280}]}>
    <View style={S.between}>
      <T kind="eyebrow">{formatLabel(entry)} · {entry.bottle.size} mL</T>
      <Chip label={entry.stageLabel}/>
    </View>
    <View style={S.row}>
      {f && <Pressable accessibilityRole={navigationRole} accessibilityLabel={`View ${f.name}`} onPress={()=>router.push(`/fragrance/${f.id}`)}><BottleArt fragrance={f} size={76}/></Pressable>}
      <View style={{flex:1,gap:3}}>
        <T kind="h3">{f?.name ?? 'Private fragrance'}</T>
        <T kind="small">{f?.brand ?? 'House not recorded'}</T>
        <T kind="small">{entry.ageLabel} · {entry.bottle.remaining}% remaining</T>
      </View>
    </View>
    <View style={{height:4,backgroundColor:C.line,borderRadius:5}}><View style={{height:4,width:`${entry.bottle.remaining}%`,backgroundColor:C.green,borderRadius:5}}/></View>
    <View style={S.between}><T kind="small">≈ {entry.spraysLeft} sprays left</T><T kind="small">about {entry.wearsLeft} wears at 3/day</T></View>
    {(entry.rating !== undefined || entry.lastWorn) && <T kind="small">{entry.rating !== undefined ? `Your rating: ${entry.rating}/5` : ''}{entry.rating !== undefined && entry.lastWorn ? ' · ' : ''}{entry.lastWorn ? `Last worn ${entry.lastWorn}` : ''}</T>}
    <T>{entry.reason}</T>
    {f && <View style={S.row}><Button title="Log a wear" small secondary onPress={onWear}/><Button title="Update fill" small onPress={onEdit}/></View>}
  </View>;
}

export default function RotationScreen(){
  const {catalog,entitlement}=useApp();const {state}=useLibrary();const {width}=useWindowDimensions();
  const allEntries=sampleRotation(state,catalog);
  const entries=entitlement.paid?allEntries:allEntries.slice(0,FREE_ROTATION_LIMIT);
  const lockedCount=allEntries.length-entries.length;
  const open=entries.filter(e=>e.daysOpen!==undefined&&e.daysOpen>=0);
  const undated=entries.filter(e=>e.daysOpen===undefined||e.daysOpen<0);
  const nextToWear=open[0];
  const nextToDrain=[...entries].sort((a,b)=>a.spraysLeft-b.spraysLeft)[0];
  const decideCount=allEntries.filter(e=>e.stage==='decide').length;
  const [wearing,setWearing]=useState<Fragrance|null>(null);
  const [editing,setEditing]=useState<RotationEntry|null>(null);
  const wide=width>760;
  return <Shell title="Sample rotation." eyebrow="Samples and decants, oldest first" back>
    <T style={{color:C.muted,maxWidth:660}}>Your samples and decants, oldest open first. See what has been open longest, what is nearly done, and what to wear before opening another vial.</T>
    <View style={[S.row,{marginVertical:22,gap:28}]}>{[[allEntries.length,'active'],[allEntries.filter(e=>e.daysOpen!==undefined&&e.daysOpen>=0).length,'open'],[decideCount,'need a decision']].map(([n,label])=><View key={label} style={{gap:3}}><T kind="metric">{n}</T><T kind="small">{label}</T></View>)}</View>
    {entries.length?<>
      {(nextToWear||nextToDrain)&&<View style={{flexDirection:wide?'row':'column',gap:14}}>
        {nextToWear&&<Spotlight entry={nextToWear} kicker="Wear next · oldest open" primary="Wear this sample" onPrimary={()=>nextToWear.fragrance&&setWearing(nextToWear.fragrance)} secondary="Update fill" onSecondary={()=>setEditing(nextToWear)}/>}
        {nextToDrain&&nextToDrain.bottle.id!==nextToWear?.bottle.id&&<Spotlight entry={nextToDrain} kicker="Drain next · fewest sprays" primary="Update fill" onPrimary={()=>setEditing(nextToDrain)} secondary={nextToDrain.fragrance?'Wear this sample':undefined} onSecondary={nextToDrain.fragrance?()=>setWearing(nextToDrain.fragrance!):undefined}/>}
      </View>}
      {open.length>0&&<View style={S.section}><View style={{gap:3}}><T kind="h2">In rotation</T><T kind="small">One card per physical sample or decant. Oldest open first.</T></View><View style={S.grid}>{open.map(entry=><RotationCard key={entry.bottle.id} entry={entry} onEdit={()=>setEditing(entry)} onWear={()=>entry.fragrance&&setWearing(entry.fragrance)}/>)}</View></View>}
      {undated.length>0&&<View style={S.section}><View style={{gap:3}}><T kind="h2">No usable open date</T><T kind="small">These items are still in your vault. Add the date you first sprayed one so its time in rotation is visible; a future date is not used.</T></View><View style={S.grid}>{undated.map(entry=><RotationCard key={entry.bottle.id} entry={entry} onEdit={()=>setEditing(entry)} onWear={()=>entry.fragrance&&setWearing(entry.fragrance)}/>)}</View></View>}
      {lockedCount>0&&<View style={[S.card,{backgroundColor:C.mist,marginTop:26}]}><LockKeyhole size={23} color={C.gold}/><T kind="h3">{lockedCount} more {lockedCount===1?'sample is':'samples are'} hidden</T><T kind="small">Plus shows the full sample rotation and every open date. The hidden items stay in your vault; nothing is removed or duplicated.</T><Button title="Unlock full rotation" onPress={()=>router.push('/premium')}/></View>}
      <View style={[S.card,{backgroundColor:C.mist,marginTop:26}]}><T kind="h3">How this is ordered</T><T kind="small">Oldest open date first, then the fewest estimated sprays. The estimates use the sampling-retailer guide of about 15 sprays per ml at three sprays a day; your own spray size will change them. A sample open for three weeks and rated 4/5 or 5/5 is labelled “Decide this week”. That is a prompt to decide, not an expiry date. Scent Library does not treat the open date as a claim that a fragrance has gone bad.</T></View>
    </>:<Empty title="No samples in rotation yet" description="Add a sample or decant from a fragrance page and record the date you first opened it. Full bottles stay in your collection and are not included here." action={<Button title="Find a fragrance" onPress={()=>router.push('/')}/>}/>}
    {wearing&&<WearForm fragrance={wearing} onClose={()=>setWearing(null)}/>}
    {editing?.fragrance&&<BottleForm existing={editing.bottle} fragrance={editing.fragrance} onClose={()=>setEditing(null)}/>}
  </Shell>;
}
