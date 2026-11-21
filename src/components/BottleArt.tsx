import React from 'react';
import Svg,{Defs,LinearGradient,Stop,Rect,Path,Ellipse,Text as SvgText} from 'react-native-svg';
import {Fragrance} from '../domain';

// Drawn in-app from the fragrance's own colour. No photograph, no scraped
// packaging artwork, no network request: every bottle on screen is generated.
const INK='#101a24', PAPER='#f4faff', RULE='#b9cfdf';
const rgb=(hex:string)=>{
  const match=/^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if(!match)return [127,150,150] as const;
  return [0,2,4].map(i=>parseInt(match[1].slice(i,i+2),16)) as unknown as readonly [number,number,number];
};
// Positive mixes toward white (glass), negative toward ink (edges, depth).
const tint=(hex:string,amount:number)=>{
  const [r,g,b]=rgb(hex),target=amount>=0?255:18,weight=Math.abs(amount);
  const mix=(channel:number)=>Math.round(channel+(target-channel)*weight);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
};
const monogram=(brand:string)=>brand.split(/\s+/).filter(word=>/[a-z]/i.test(word))
  .map(word=>word[0]!.toUpperCase()).join('').slice(0,3)||'SL';

export function BottleArt({fragrance,size=150}:{fragrance:Fragrance;size?:number}){
  const key=fragrance.id.replace(/[^a-z0-9]/gi,'')||'scent';
  const glass=tint(fragrance.color,0.6), edge=tint(fragrance.color,-0.5);
  const top=tint(fragrance.color,0.12), base=tint(fragrance.color,-0.34);
  return <Svg width={size} height={Math.round(size*1.35)} viewBox="0 0 100 135"
    accessibilityRole="image" accessibilityLabel={`${fragrance.name} by ${fragrance.brand}, generated bottle illustration`}>
    <Defs>
      <LinearGradient id={`glass${key}`} x1="0" y1="0" x2="1" y2="0">
        <Stop offset="0" stopColor={edge} stopOpacity="0.34"/>
        <Stop offset="0.16" stopColor={glass} stopOpacity="0.98"/>
        <Stop offset="0.44" stopColor="#f7fcff" stopOpacity="0.98"/>
        <Stop offset="0.86" stopColor={glass} stopOpacity="0.98"/>
        <Stop offset="1" stopColor={edge} stopOpacity="0.4"/>
      </LinearGradient>
      <LinearGradient id={`liquid${key}`} x1="0" y1="0" x2="0.3" y2="1">
        <Stop offset="0" stopColor={top}/>
        <Stop offset="1" stopColor={base}/>
      </LinearGradient>
    </Defs>
    <Ellipse cx="50" cy="124" rx="24" ry="4" fill={INK} opacity="0.13"/>
    <Rect x="45.5" y="22" width="9" height="12" fill={`url(#glass${key})`} stroke={edge} strokeOpacity="0.35" strokeWidth="0.7"/>
    <Path d="M28 48 Q28 33 44 33 L56 33 Q72 33 72 48 L72 112 Q72 120 64 120 L36 120 Q28 120 28 112 Z"
      fill={`url(#glass${key})`} stroke={edge} strokeOpacity="0.55" strokeWidth="1"/>
    <Path d="M31 60 L69 60 L69 112 Q69 117 64 117 L36 117 Q31 117 31 112 Z" fill={`url(#liquid${key})`}/>
    <Ellipse cx="50" cy="60" rx="19" ry="1.7" fill={tint(fragrance.color,0.42)} opacity="0.85"/>
    <Rect x="32.6" y="42" width="4" height="66" rx="2" fill="#f7fcff" opacity="0.6"/>
    <Rect x="64.4" y="46" width="2" height="54" rx="1" fill="#f7fcff" opacity="0.35"/>
    <Rect x="40" y="9" width="20" height="12.5" rx="1.6" fill={INK}/>
    <Rect x="41.6" y="10.4" width="16.8" height="2.1" rx="1" fill="#f7fcff" opacity="0.16"/>
    <Rect x="37" y="66" width="26" height="27" rx="1.2" fill={PAPER} stroke={edge} strokeOpacity="0.22" strokeWidth="0.8"/>
    <SvgText x="50" y="79" fontSize="9" fontWeight="600" fill={INK} textAnchor="middle" letterSpacing="0.6">{monogram(fragrance.brand)}</SvgText>
    <Rect x="42.5" y="83" width="15" height="0.9" fill={RULE}/>
  </Svg>;
}
