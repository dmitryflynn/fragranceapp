import {beforeAll,afterAll,describe,it,expect} from 'vitest';
import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs/promises';
let db:PGlite;
const a='00000000-0000-0000-0000-000000000001',b='00000000-0000-0000-0000-000000000002';
async function login(id:string,admin=false){await db.exec(`reset role; select set_config('test.uid','${id}',false); select set_config('test.jwt','{"app_metadata":{"catalog_admin":${admin}}}',false); set role authenticated;`);}
async function write(id:string,version:number,mutation:string,data={name:'a'}){return (await db.query<{result:any}>(`select public.write_library_record($1,'shelf',$2::jsonb,$3,$4,false) as result`,[id,JSON.stringify(data),version,mutation])).rows[0].result;}
beforeAll(async()=>{db=new PGlite();await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);insert into auth.users values('${a}'),('${b}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('test.jwt',true),''),'{}')::jsonb$$;grant usage on schema auth,public to anon,authenticated;grant execute on function auth.uid(),auth.jwt() to anon,authenticated;`);await db.exec(await fs.readFile('supabase/migrations/001_library.sql','utf8'));await db.exec(await fs.readFile('supabase/migrations/002_reject_null_revision.sql','utf8'));},30000);
afterAll(async()=>await db.close());
describe('database isolation and revision protocol',()=>{
 it('creates a revision and safely retries the same mutation',async()=>{await login(a);const first=await write('shelf-a',0,'mutation-a');expect(first.status).toBe('ok');expect(first.record.version).toBe(1);expect((await write('shelf-a',0,'mutation-a')).record.version).toBe(1);});
 it('returns a conflict without losing the accepted version',async()=>{await login(a);expect((await write('shelf-a',1,'mutation-b',{name:'new'})).record.version).toBe(2);const conflict=await write('shelf-a',1,'stale-device',{name:'old'});expect(conflict.status).toBe('conflict');expect(conflict.record.data.name).toBe('new');});
 it('isolates records belonging to separate users',async()=>{await login(b);expect((await db.query('select * from public.library_records')).rows).toHaveLength(0);expect((await write('shelf-a',0,'user-b')).record.version).toBe(1);await login(a);expect((await db.query('select * from public.library_records')).rows).toHaveLength(1);});
 it('prevents direct revision bypass and forged premium entitlements',async()=>{await login(a);await expect(db.exec(`update public.library_records set version=999`)).rejects.toThrow();await expect(db.exec(`insert into public.entitlements(user_id,premium)values('${a}',true)`)).rejects.toThrow();});
 it('denies ordinary users catalog publication but allows a server-assigned admin',async()=>{await login(a);await expect(db.exec(`insert into public.catalog(id,payload,published)values('x','{"id":"x","name":"X","brand":"B","concentration":"EDP","source":"https://example.com"}',true)`)).rejects.toThrow();await login(a,true);await db.exec(`insert into public.catalog(id,payload,published)values('x','{"id":"x","name":"X","brand":"B","concentration":"EDP","source":"https://example.com"}',true)`);expect((await db.query('select * from public.catalog')).rows).toHaveLength(1);});
});


describe('malformed revision inputs',()=>{
 it('rejects NULL revisions rather than bypassing optimistic concurrency',async()=>{
  await login(a);
  await write('null-guard',0,'initial',{name:'original'});
  await expect(db.query("select public.write_library_record($1,'shelf',$2::jsonb,NULL,$3,false)",['null-guard','{"name":"overwrite"}','null-update'])).rejects.toThrow('Invalid revision');
  const row=await db.query<{data:{name:string}}>("select data from public.library_records where id='null-guard'");
  expect(row.rows[0].data.name).toBe('original');
 });
 it('does not expose unpublished catalog rows or any library rows to anonymous users',async()=>{
  await login(a,true);
  await db.exec(`insert into public.catalog(id,payload,published)values('draft','{"id":"draft","name":"X","brand":"B","concentration":"EDP","source":"https://example.com"}',false)`);
  await db.exec("reset role; select set_config('test.uid','',false); select set_config('test.jwt','{}',false); set role anon;");
  expect((await db.query("select * from public.catalog where id='draft'")).rows).toHaveLength(0);
  await expect(db.query('select * from public.library_records')).rejects.toThrow();
  await expect(db.query("select public.write_library_record('x','shelf','{}',0,'anonymous',false)")).rejects.toThrow();
 });
});
