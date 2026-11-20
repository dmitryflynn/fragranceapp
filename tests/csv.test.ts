import {describe,it,expect} from 'vitest';
import {emptySnapshot,edit,Bottle,ListEntry,Wear,items,validateImport} from '../src/domain';
import {catalog} from '../src/catalog';
import {libraryCsv,parseLibraryCsv} from '../src/csv';
const bottle=(patch:Partial<Bottle>={}):Bottle=>({fragranceId:'fabulous',format:'bottle',size:100,remaining:80,price:320,currency:'USD',purchased:'2026-01-05',finished:false,packaging:'box',...patch});
const lines=(csv:string)=>csv.split('\r\n').filter(Boolean);
describe('spreadsheet export',()=>{
 it('writes one header and one row per item, wear and list entry',()=>{
  let s=edit(emptySnapshot(),'bottle',bottle(),'item-one');
  s=edit(s,'bottle',bottle({format:'sample',size:2,remaining:100,price:undefined}),'item-two');
  s=edit(s,'wear',{fragranceId:'oud-wood',date:'2026-11-01',rating:5,occasion:'Home',notes:''} as Wear,'wear-one');
  s=edit(s,'list',{fragranceId:'blanche',status:'tested',rating:4,decision:'pass',notes:'Clean.'} as ListEntry,'list-one');
  const rows=lines(libraryCsv(s,catalog));
  expect(rows).toHaveLength(5);
  expect(rows[0].startsWith('\uFEFFrecord_type,')).toBe(true);
  expect(rows.filter(r=>r.startsWith('item,')).length).toBe(2);
  expect(rows.filter(r=>r.startsWith('wear,')).length).toBe(1);
  expect(rows.filter(r=>r.startsWith('list,')).length).toBe(1);
 });
 it('quotes commas, quotes and newlines without losing the cell',()=>{
  let s=edit(emptySnapshot(),'bottle',bottle({packaging:'Box, sealed'}),'item-one');
  s=edit(s,'bottle',bottle({fragranceId:'oud-wood',packaging:'He said "no", then\nleft'}),'item-two');
  const csv=libraryCsv(s,catalog);
  expect(csv).toContain('"Box, sealed"');
  expect(csv).toContain('"He said ""no"", then\nleft"');
 });
 it('keeps batch, opening date and source on the item row and names unknown fragrances honestly',()=>{
  let s=edit(emptySnapshot(),'bottle',bottle({batch:'A21',opened:'2026-02-14',acquiredFrom:'Swap'}),'item-one');
  s=edit(s,'bottle',bottle({fragranceId:'private-made-up',packaging:'Decant from a friend'}),'item-two');
  const rows=lines(libraryCsv(s,catalog));
  expect(rows[1]).toContain('A21');
  expect(rows[1]).toContain('2026-02-14');
  expect(rows[2]).toContain('Private fragrance');
 });
});
describe('spreadsheet import',()=>{
 it('round-trips items, wears, lists, shelves and private fragrances',()=>{
  let s=edit(emptySnapshot(),'shelf',{name:'Evening shelf'},'shelf-evening');
  s=edit(s,'bottle',bottle({shelfId:'shelf-evening',packaging:'Box, sealed\nwith card'}),'item-one');
  s=edit(s,'wear',{fragranceId:'oud-wood',date:'2026-11-01',rating:5,occasion:'Home',notes:'Warm, resinous\nstayed close'} as Wear,'wear-one');
  s=edit(s,'list',{fragranceId:'blanche',status:'tested',rating:4,decision:'pass',notes:'Clean.'} as ListEntry,'list-one');
  s=edit(s,'bottle',bottle({fragranceId:'private-made-up',packaging:'Decant from a friend'}),'item-two');
  const parsed=parseLibraryCsv(libraryCsv(s,catalog),catalog);
  expect(()=>validateImport(parsed)).not.toThrow();
  const bottles=items<Bottle>(parsed,'bottle');
  const shelf=items<{name:string}>(parsed,'shelf').find(s=>s.name==='Evening shelf');
  expect(bottles).toHaveLength(2);
  expect(bottles.find(b=>b.id==='item-one')?.packaging).toBe('Box, sealed\nwith card');
  expect(bottles.find(b=>b.id==='item-one')?.shelfId).toBe(shelf?.id);
  expect(bottles.find(b=>b.id==='item-two')?.fragranceId).toBe('private-made-up');
  expect(items<Wear>(parsed,'wear')[0]?.notes).toBe('Warm, resinous\nstayed close');
  expect(items<ListEntry>(parsed,'list')[0]?.decision).toBe('pass');
  expect(parsed.records['private-made-up']?.kind).toBe('fragrance');
 });
 it('rejects malformed numbers, repeated IDs and unclosed quotes',()=>{
  const header='record_type,record_id,fragrance_id,fragrance,house,concentration,family,format,size_ml,fill_pct,currency,notes';
  const row='item,item-one,fabulous,Fucking Fabulous,Tom Ford,Eau de parfum,Amber,bottle,not-a-number,80,USD,Box';
  expect(()=>parseLibraryCsv(`${header}\r\n${row}\r\n`,catalog)).toThrow('not a number');
  expect(()=>parseLibraryCsv(`${header}\r\n${row.replace('not-a-number','100')}\r\n${row.replace('not-a-number','100')}\r\n`,catalog)).toThrow('repeats');
  expect(()=>parseLibraryCsv('record_type,fragrance_id\r\nitem,"fabulous\r\n',catalog)).toThrow('unclosed');
 });
});
describe('optional item provenance',()=>{
 it('accepts a batch, source and opening date and rejects an impossible date',()=>{
  expect(()=>validateImport(edit(emptySnapshot(),'bottle',bottle({batch:'A21',acquiredFrom:'Gift',opened:'2026-02-14'}),'one'))).not.toThrow();
  expect(()=>validateImport(edit(emptySnapshot(),'bottle',bottle({opened:'14/02/2026'}),'one'))).toThrow();
  expect(()=>validateImport(edit(emptySnapshot(),'bottle',bottle({batch:'x'.repeat(61)}),'one'))).toThrow();
 });
 it('still accepts items saved before these fields existed',()=>{
  expect(()=>validateImport(edit(emptySnapshot(),'bottle',bottle(),'one'))).not.toThrow();
 });
});
