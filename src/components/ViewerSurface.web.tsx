import React,{forwardRef,useEffect,useImperativeHandle,useRef} from 'react';
export type SurfaceHandle={send:(data:unknown)=>void};
const Surface=forwardRef<SurfaceHandle,{html:string;onEvent:(event:string)=>void}>(function Surface({html,onEvent},ref){
 const frame=useRef<HTMLIFrameElement>(null);
 useImperativeHandle(ref,()=>({send:data=>frame.current?.contentWindow?.postMessage(JSON.stringify(data),'*')}));
 useEffect(()=>{const handler=(e:MessageEvent)=>{if(e.source!==frame.current?.contentWindow)return;try{const data=JSON.parse(e.data);if(['ready','error','sprayed'].includes(data.type))onEvent(data.type);}catch{}};window.addEventListener('message',handler);return()=>window.removeEventListener('message',handler);},[onEvent]);
 return <iframe ref={frame} title="Interactive fragrance bottle. Drag to rotate and pinch or scroll to zoom." srcDoc={html} sandbox="allow-scripts" style={{border:0,width:'100%',height:'100%',background:'transparent',touchAction:'none'}}/>;
});
export default Surface;
