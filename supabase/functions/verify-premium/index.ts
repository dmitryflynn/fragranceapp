// Deploy with JWT verification enabled. Secrets remain server-side.
// deno-lint-ignore-file no-explicit-any
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.118.0';
Deno.serve(async(request:Request)=>{
 const origin=request.headers.get('Origin');
 const allowed=(Deno.env.get('ALLOWED_ORIGINS')??'http://localhost:8087,http://127.0.0.1:8087').split(',');
 const headers:Record<string,string>={'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 if(origin&&!allowed.includes(origin))return new Response('Origin not allowed',{status:403});
 if(origin)headers['Access-Control-Allow-Origin']=origin;
 const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 const authorization=request.headers.get('Authorization');
 if(!authorization)return json({error:'Unauthorized'},401);
 const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!;
 const client=createClient(url,anon,{global:{headers:{Authorization:authorization}}});
 const {data,error}=await client.auth.getUser();
 if(error||!data.user)return json({error:'Unauthorized'},401);
 const secret=Deno.env.get('REVENUECAT_SECRET_KEY');
 if(!secret)return json({error:'Billing verification is not configured'},503);
 const response=await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(data.user.id)}`,{headers:{Authorization:`Bearer ${secret}`}});
 if(!response.ok)return json({error:'Could not verify store entitlement'},502);
 const body:any=await response.json();
 const entitlement=body.subscriber?.entitlements?.collector_plus;
 const premium=!!entitlement&&(!entitlement.expires_date||Date.parse(entitlement.expires_date)>Date.now());
 const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 const saved=await admin.from('entitlements').upsert({user_id:data.user.id,premium,expires_at:entitlement?.expires_date??null});
 if(saved.error)return json({error:'Could not update entitlement'},500);
 return json({premium});
});
