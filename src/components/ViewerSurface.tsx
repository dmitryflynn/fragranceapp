import React,{forwardRef,useImperativeHandle,useRef} from 'react';
import { WebView,WebViewProps } from 'react-native-webview';
// react-native-webview 14 declares its class generic default as undefined,
// which makes the public JSX props never in strict TypeScript. Narrow that
// declaration at this adapter boundary; the runtime component is unchanged.
type NativeHandle={postMessage:(message:string)=>void};
const NativeWebView=WebView as unknown as React.ComponentType<WebViewProps&{ref?:React.Ref<NativeHandle>}>;
export type SurfaceHandle={send:(data:unknown)=>void};
const Surface=forwardRef<SurfaceHandle,{html:string;onEvent:(event:string)=>void}>(function Surface({html,onEvent},ref){
 const view=useRef<NativeHandle>(null);
 useImperativeHandle(ref,()=>({send:data=>view.current?.postMessage(JSON.stringify(data))}));
 return <NativeWebView ref={view} originWhitelist={['*']} source={{html}} javaScriptEnabled scrollEnabled={false} onShouldStartLoadWithRequest={r=>r.url==='about:blank'} onMessage={e=>{try{onEvent(JSON.parse(e.nativeEvent.data).type);}catch{}}} onError={()=>onEvent('error')} style={{backgroundColor:'transparent'}} accessible accessibilityLabel="Interactive fragrance bottle" accessibilityHint="Use the Bottle, 360, cap and spray controls below."/>;
});
export default Surface;
