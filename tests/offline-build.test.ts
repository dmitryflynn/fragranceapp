import {it,expect} from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

it('changes the offline cache identity when content changes without a filename change',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'scent-cache-test-'));
 try{
  await fs.mkdir(path.join(dir,'dist'));
  await fs.writeFile(path.join(dir,'dist/index.html'),'first');
  const script=path.resolve('scripts/build-offline.mjs');
  execFileSync(process.execPath,[script],{cwd:dir});
  const first=await fs.readFile(path.join(dir,'dist/sw.js'),'utf8');
  await fs.writeFile(path.join(dir,'dist/index.html'),'second');
  execFileSync(process.execPath,[script],{cwd:dir});
  const second=await fs.readFile(path.join(dir,'dist/sw.js'),'utf8');
  expect(first.match(/scent-shell-[a-f0-9]+/)?.[0]).not.toBe(second.match(/scent-shell-[a-f0-9]+/)?.[0]);
  execFileSync(process.execPath,[script],{cwd:dir});
  expect(await fs.readFile(path.join(dir,'dist/sw.js'),'utf8')).toBe(second);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
