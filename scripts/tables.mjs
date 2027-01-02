// The catalog as the server reads it, and the tables search.js works out from it.
//
// Vercel starts the server again after every quiet spell. Reading 143,747 scents and working
// these tables out took most of the first answer, so that is done here, once per release, by
// search.js itself. Phones have no such file and make each table when they first need it.
//
// Each group is packed by itself and opened when something asks for it. Inside are the lists
// one after the other: numbers as they lie in memory, and everything else as text.
import {gzipSync} from 'node:zlib'
const kinds=['Uint8Array','Uint16Array','Uint32Array','Float32Array']
export function packGroup(group){
 const parts=[],fields={};let at=0
 for(const [name,value] of Object.entries(group)){
  const kind=ArrayBuffer.isView(value)?value.constructor.name:typeof value==='string'?'text':'json'
  if(ArrayBuffer.isView(value)&&!kinds.includes(kind))throw Error('Unknown list '+name)
  const bytes=ArrayBuffer.isView(value)?Buffer.from(value.buffer,value.byteOffset,value.byteLength):Buffer.from(kind==='text'?value:JSON.stringify(value))
  fields[name]=[kind,at,ArrayBuffer.isView(value)?value.length:bytes.length]
  // Lists of numbers have to start at a multiple of four.
  const pad=(4-bytes.length%4)%4
  parts.push(bytes,Buffer.alloc(pad));at+=bytes.length+pad
 }
 return {fields,bytes:gzipSync(Buffer.concat(parts),{level:9})}
}
// Copied into the server as it stands, so it can't use anything from this file.
export function openGroup(bytes,fields){
 if(bytes.byteOffset%4)bytes=Uint8Array.from(bytes)
 const lists={Uint8Array,Uint16Array,Uint32Array,Float32Array},out={}
 for(const [name,[kind,at,size]] of Object.entries(fields)){
  if(lists[kind])out[name]=new lists[kind](bytes.buffer,bytes.byteOffset+at,size)
  else{
   const text=Buffer.from(bytes.buffer,bytes.byteOffset+at,size).toString()
   out[name]=kind==='text'?text:JSON.parse(text)
  }
 }
 return out
}
