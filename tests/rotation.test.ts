import {describe,it,expect} from 'vitest';
import {emptySnapshot,edit,Bottle,ListEntry,Wear} from '../src/domain';
import {catalog} from '../src/catalog';
import {libraryCsv,parseLibraryCsv} from '../src/csv';
import {daysSince,sampleRotation} from '../src/rotation';

const sample=(patch:Partial<Bottle>={}):Bottle=>({
  fragranceId:'fabulous',format:'sample',size:2,remaining:100,currency:'USD',
  finished:false,packaging:'Glass vial',opened:'2026-10-01',...patch,
});

describe('sample rotation',()=>{
  it('lists each active sample and decant once, oldest open first, with undated items last',()=>{
    let s=edit(emptySnapshot(),'bottle',sample({opened:'2026-11-01'}),'newer');
    s=edit(s,'bottle',sample({opened:'2026-10-01'}),'older');
    s=edit(s,'bottle',sample({fragranceId:'oud-wood',format:'decant',size:5,remaining:40,opened:'2026-10-20'}),'decant');
    s=edit(s,'bottle',sample({format:'bottle'}),'full-bottle');
    s=edit(s,'bottle',sample({finished:true,remaining:0}),'finished');
    s=edit(s,'bottle',sample({opened:undefined}),'no-date');
    const entries=sampleRotation(s,catalog,'2026-11-17');
    expect(entries.map(e=>e.bottle.id)).toEqual(['older','decant','newer','no-date']);
    expect(entries).toHaveLength(4);
    expect(entries[0]).toMatchObject({daysOpen:47,spraysLeft:30,wearsLeft:10,ageLabel:'Opened 47 days ago'});
    expect(entries[3].stage).toBe('unopened');
    expect(entries[3].reason).toContain('Add the date');
  });

  it('uses the documented spray estimate and flags a four-star sample open for three weeks',()=>{
    let s=edit(emptySnapshot(),'bottle',sample({size:2,remaining:100,opened:'2026-10-01'}),'sample-one');
    s=edit(s,'wear',{fragranceId:'fabulous',date:'2026-11-10',rating:4,occasion:'Home',notes:''} as Wear,'wear-one');
    const entry=sampleRotation(s,catalog,'2026-11-17')[0];
    expect(entry.spraysLeft).toBe(30);
    expect(entry.wearsLeft).toBe(10);
    expect(entry.stage).toBe('decide');
    expect(entry.stageLabel).toBe('Decide this week');
    expect(entry.rating).toBe(4);
    expect(entry.reason).toContain('This is the week to decide');
  });

  it('does not call a decided or lower-rated sample a decision prompt',()=>{
    let s=edit(emptySnapshot(),'bottle',sample({opened:'2026-10-01'}),'sample-one');
    s=edit(s,'wear',{fragranceId:'fabulous',date:'2026-11-10',rating:5,occasion:'Home',notes:''} as Wear,'wear-one');
    s=edit(s,'list',{fragranceId:'fabulous',status:'tested',decision:'pass'} as ListEntry,'list-one');
    const decided=sampleRotation(s,catalog,'2026-11-17')[0];
    expect(decided.stage).not.toBe('decide');
    expect(decided.reason).toContain('marked this as a pass');
    const lower=sampleRotation(edit(emptySnapshot(),'bottle',sample({opened:'2026-10-01'}),'sample-one'),catalog,'2026-11-17')[0];
    expect(lower.stage).not.toBe('decide');
    expect(lower.reason).toContain('Finish it and record a decision');
  });

  it('keeps open, fill and format through CSV export/import',()=>{
    const s=edit(emptySnapshot(),'bottle',sample({size:2,remaining:70,opened:'2026-10-27'}),'sample-one');
    const parsed=parseLibraryCsv(libraryCsv(s,catalog),catalog);
    const entries=sampleRotation(parsed,catalog,'2026-11-17');
    expect(entries).toHaveLength(1);
    expect(entries[0].bottle).toMatchObject({id:'sample-one',format:'sample',size:2,remaining:70,opened:'2026-10-27'});
    expect(entries[0].daysOpen).toBe(21);
    expect(entries[0].spraysLeft).toBe(21);
  });

  it('handles invalid and future dates without inventing an age',()=>{
    expect(daysSince('not-a-date','2026-11-17')).toBeUndefined();
    const s=edit(emptySnapshot(),'bottle',sample({opened:'2026-12-01'}),'future');
    const entry=sampleRotation(s,catalog,'2026-11-17')[0];
    expect(entry.daysOpen).toBe(-14);
    expect(entry.ageLabel).toBe('Open date is in the future');
    expect(entry.stage).toBe('unopened');
  });
});
