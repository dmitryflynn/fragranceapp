import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const root=process.cwd();
const skip=new Set(['.git','node_modules','.npm-cache','.expo','.baseline','artifacts','dist','native-dist','test-results','playwright-report']);
async function walk(dir){const out=[];for(const e of await fs.readdir(dir,{withFileTypes:true})){if(e.isSymbolicLink())continue;if(e.isDirectory()){if(!skip.has(e.name))out.push(...await walk(path.join(dir,e.name)));}else out.push(path.join(dir,e.name));}return out;}
const files=(await walk(root)).sort();
const findings=[];
const patterns=[['private-key',/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],['aws-access-key',/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],['github-token',/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/],['stripe-secret',/\bsk_live_[A-Za-z0-9]{16,}\b/],['supabase-secret',/\bsb_secret_[A-Za-z0-9_-]{16,}\b/],['jwt',/\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}\b/]];
for(const file of files){const rel=path.relative(root,file).replaceAll('\\','/');if(path.basename(file).startsWith('.env')&&path.basename(file)!=='.env.example'){findings.push({path:rel,rule:'private-env-file'});continue;}if(!/\.(?:mjs|cjs|js|ts|tsx|json|sql|md|yml|yaml|txt)$/.test(file))continue;const text=await fs.readFile(file,'utf8');for(const [rule,re] of patterns){if(re.test(text))findings.push({path:rel,rule});}}
for(const dir of ['dist','native-dist']){try{async function scan(dir){for(const e of await fs.readdir(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory())await scan(file);else if(/\.(js|html|json|hbc)$/.test(file)){const text=await fs.readFile(file,'utf8');for(const [rule,re]of patterns)if(re.test(text))findings.push({path:path.relative(root,file),rule});}}}await scan(path.join(root,dir));}catch(e){if(e.code!=='ENOENT')throw e;}}
const lock=JSON.parse(await fs.readFile('package-lock.json','utf8'));
const pkg=JSON.parse(await fs.readFile('package.json','utf8'));
const dependencies=Object.entries(lock.packages).filter(([p])=>p).map(([p,v])=>({path:p,version:v.version,license:v.license??'UNKNOWN—review required',development:!!v.dev,integrity:!!v.integrity,registry:v.resolved?new URL(v.resolved).host:null}));
const report={node:process.version,platform:process.platform,lockSha256:crypto.createHash('sha256').update(await fs.readFile('package-lock.json')).digest('hex'),sourceFiles:files.length,direct:pkg.dependencies,dev:pkg.devDependencies,packages:dependencies.length,unknownLicenses:dependencies.filter(d=>d.license.startsWith('UNKNOWN')).length,findings,limitations:'Pattern scan only; no entropy scan or live-account security certification. Dependency inventory comes from lockfile, not legal clearance.'};
await fs.mkdir('docs/m0/evidence',{recursive:true});
await fs.writeFile('docs/m0/evidence/dependencies.json',JSON.stringify(dependencies,null,2)+'\n');
await fs.writeFile('docs/m0/evidence/audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
if(findings.length)process.exitCode=1;
