import React,{useState} from 'react';
import {View} from 'react-native';
import {useApp} from './provider';
import {Button,Shell,S,T,C} from './ui';
// Free keeps everything a collector needs to trust the app with their library.
// Plus sells interpretation of that library, never access to the user's own data.
const FREE=['Unlimited bottles, samples and decants','Batch codes, opening dates and where each item came from','Catalog search plus private entries for missing fragrances','Wear journal and sample decisions','Bottle illustration and 360° views','JSON backup and CSV spreadsheet export','Cloud backup and sync when a backend is configured'];
const PLUS=['The full sample rotation, not just the first two items','Note overlap across what you own','A 30-day recap of what you actually wear','Bottles you have not reached for','Cost per recorded wear, by currency','Recommendation controls and shelf themes'];

export default function Premium(){
 const {session,entitlement,offers,billingAvailable,isMockEntitlement,notice,loadOffers,purchase,restore,refreshEntitlement}=useApp();
 const [busy,setBusy]=useState(false);
 const act=async(fn:()=>Promise<unknown>)=>{setBusy(true);try{await fn();}catch(e){notice((e as any)?.userCancelled?'Purchase canceled':e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const canPurchase=billingAvailable&&(!!session||isMockEntitlement)&&!busy;
 const status=entitlement.paid
  ? `Plus is active${entitlement.source==='mock'?' through the local preview adapter':entitlement.source==='account'?' through your account entitlement':' through the store'}. Your paid surfaces are unlocked.`
  : isMockEntitlement
   ? 'Live store pricing is not configured. This web build uses a local preview adapter: activating Plus does not charge you and is not an App Store or Play Store purchase.'
   : !billingAvailable
    ? 'Purchases are not configured in this build. No payment is collected. The free collection tools keep working.'
    : !session
     ? 'Sign in before viewing store offers or restoring a purchase.'
     : 'Load the available store offers to see the configured plan and price.';
 return <Shell title="A little more perspective." eyebrow="Scent Library Plus" back>
 <View style={[S.card,{maxWidth:650}]}><T kind="h2">More insight into what you already love.</T><T>Plus reads the collection you already keep: what overlaps, what you reach for, and what your bottles actually cost you per wear. Nothing about your library is locked behind it.</T><T kind="small">{status}</T>{isMockEntitlement&&<T kind="small" style={{color:C.green}}>Local preview adapter · no live price · no payment collected.</T>}</View>
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:16,maxWidth:650,marginTop:16}}>
  <View style={[S.card,{flex:1,minWidth:260}]}><T kind="eyebrow">Always free</T>{FREE.map(line=><T key={line} kind="small">✓ {line}</T>)}</View>
  <View style={[S.card,{flex:1,minWidth:260}]}><T kind="eyebrow" style={{color:C.gold}}>With Plus</T>{PLUS.map(line=><T key={line} kind="small">• {line}</T>)}<T kind="small">Your free records stay yours if Plus ends. Export them at any time.</T></View>
 </View>
 <View style={[S.card,{maxWidth:650,marginTop:16}]}><T kind="h3">Plans</T><T kind="small">Plus is sold as a subscription through the App Store or Play Store, so Apple or Google handles payment, renewal and cancellation. Any lifetime option appears here only if the configured store offering includes it.</T><Button title={busy?'Working…':'Load available offers'} disabled={!billingAvailable||busy||(!session&&!isMockEntitlement)} onPress={()=>void act(loadOffers)}/>{!offers.length&&<T kind="small">{isMockEntitlement?'The local preview plan is unavailable. Refresh the preview adapter.':'No plan offers are available yet. No price is guessed.'}</T>}
 {!entitlement.paid&&offers.map(o=><View key={o.id} style={S.card}><T kind="h3">{o.title}</T><T>{o.description}</T><T>{o.price}</T><T kind="small">{o.mock?'Local preview only. This is not a store product.':'Review renewal terms and cancellation options in the store confirmation sheet before purchasing.'}</T><Button title={o.mock?'Activate preview Plus':`Continue · ${o.price}`} disabled={!canPurchase} onPress={()=>void act(async()=>{await purchase(o.id);notice('Plus is active on this device.');})}/></View>)}
 {entitlement.paid&&<View style={[S.card,{backgroundColor:C.mist}]}><T kind="h3">Plus is active</T><T kind="small">The full rotation and advanced insights are available. Restore or refresh if another device changed your entitlement.</T></View>}
 <Button title="Restore purchases" secondary disabled={!billingAvailable||busy||(!session&&!isMockEntitlement)} onPress={()=>void act(async()=>{await restore();notice('Entitlement refreshed.');})}/><Button title="Refresh entitlement" secondary disabled={busy||(!billingAvailable&&!session)} onPress={()=>void act(async()=>{await refreshEntitlement();notice('Entitlement refreshed.');})}/><T kind="small">No price is shown until the store returns one. A purchase is never simulated in a preview build; the local preview adapter is explicitly labelled.</T></View>
 <View style={[S.card,{maxWidth:650,marginTop:16}]}><T kind="h3">Where the money is not</T><T kind="small">We do not sell your collection, copy, or wear history. Plus does not include partner offers presented as recommendations; any retailer link is labelled and separate from your insights.</T></View>
 </Shell>;
}
