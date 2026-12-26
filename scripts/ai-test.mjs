// Runs the questions in ai/cases.mjs against the real model and prints what it said.
//
//   npm run ai:test                 uses the Claude plan you are signed in to on this computer
//   npm run ai:test -- --nim        uses NVIDIA_API_KEY and the same code as the live app
//   npm run ai:test -- --key        uses ANTHROPIC_API_KEY, for comparing with Claude
//   npm run ai:test -- funeral      runs only the cases whose name matches
//
// This is for building and testing only. The live app must always use an API key,
// because a personal plan can't be used to answer other people's questions. NVIDIA's free
// key is for testing too, so it is only on for the owner.
import {spawn} from 'node:child_process'
import {tmpdir} from 'node:os'
import {cases} from '../ai/cases.mjs'
import {checkAnswer} from '../ai/check.mjs'
import {askModels,cleanInput} from '../vercel/ai.mjs'
import {effort,models,promptVersion,schemas,systemPrompt,userMessage} from '../ai/prompt.mjs'

const args=process.argv.slice(2),useKey=args.includes('--key'),useNim=args.includes('--nim'),want=args.filter(a=>!a.startsWith('--')).join(' ')
const parse=s=>{try{return JSON.parse(String(s).replace(/^```(json)?|```$/g,'').trim())}catch{return null}}
const plan=(job,input)=>new Promise((done,fail)=>{
 // Runs from an empty place with no tools, so nothing on this computer reaches the model.
 const p=spawn('claude',['-p','--model',models[job],'--effort',effort[job],'--system-prompt',systemPrompt(job),'--json-schema',JSON.stringify(schemas[job]),'--output-format','json','--tools','','--strict-mcp-config','--setting-sources','','--no-session-persistence'],{cwd:tmpdir()})
 let out='';p.stdout.on('data',d=>out+=d);p.on('error',()=>fail(Error('Install Claude Code and sign in first')))
 p.on('close',()=>{const r=parse(out);if(!r||r.is_error)return fail(Error(r?.result||'No answer'));done(r.structured_output??parse(r.result))})
 p.stdin.end(userMessage(input))
})
const key=async(job,input)=>{
 const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY||'','anthropic-version':'2023-06-01'},body:JSON.stringify({model:models[job],max_tokens:2000,system:systemPrompt(job),output_config:{effort:effort[job],format:{type:'json_schema',schema:schemas[job]}},messages:[{role:'user',content:userMessage(input)}]})})
 const body=await r.json()
 if(!r.ok)throw Error(body.error?.message||'Request failed')
 return parse(body.content.filter(x=>x.type==='text').map(x=>x.text).join(''))
}
// The live path, checker included. Paced so the free limit is never reached. Calendar
// questions are skipped, because the live app doesn't send events to a testing service.
const nim=async(job,input)=>{
 await new Promise(r=>setTimeout(r,2500))
 const {answer,reason,model,ms}=await askModels(job,{...cleanInput(job,input),...(input.web?{web:input.web}:{})},{key:process.env.NVIDIA_API_KEY||'',env:process.env})
 if(reason==='key')throw Error('Set NVIDIA_API_KEY to a working key')
 console.log(`     ${answer?model:'no answer, '+reason} ${ms}ms`)
 return answer
}
const list=cases.filter(c=>!(useNim&&c.input.events)&&(!want||c.name.includes(want)));let good=0
console.log(`Prompt version ${promptVersion}, ${list.length} questions, ${useNim?'NVIDIA':useKey?'API key':'your Claude plan'}\n`)
for(const c of list){
 let result,raw
 try{raw=await (useNim?nim:useKey?key:plan)(c.job,c.input);const answer=checkAnswer(c.job,raw,c.input);result=answer?c.expect(answer):'blocked by the checker'}
 catch(e){console.error('Stopped. '+e.message);process.exit(1)}
 if(result===true)good++
 console.log(`${result===true?'ok  ':'FAIL'} ${c.name}${result===true?'':'  ('+result+')'}\n     ${JSON.stringify(raw)}`)
}
console.log(`\n${good} of ${list.length} passed`)
process.exit(good===list.length?0:1)
