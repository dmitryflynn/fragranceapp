import { Bottle, Fragrance, ListEntry, Snapshot, Wear, edit, emptySnapshot, items, uid } from './domain';

// One flat table per export, with a record_type column. Collectors already run
// multi-tab spreadsheets; a single sortable sheet is the least surprising shape.
const COLUMNS = ['record_type','record_id','fragrance_id','fragrance','house','concentration','family','format','size_ml','fill_pct','finished','price','currency','purchased','opened','batch','acquired_from','shelf','date','rating','occasion','longevity_h','projection','trail','list_status','decision','notes'] as const;
type Column = (typeof COLUMNS)[number];
type Row = Partial<Record<Column, string | number | undefined>>;

// Quote only when needed, per RFC 4180, and keep embedded newlines intact.
const cell = (value: string | number | undefined) => {
  const text = value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function libraryCsv(snapshot: Snapshot, catalog: Fragrance[]): string {
  const fragrances = new Map(catalog.map(f => [f.id, f]));
  const shelves = new Map(items<{ name: string }>(snapshot, 'shelf').map(s => [s.id, s.name]));
  const rows: Row[] = [];
  const identity = (fragranceId: string): Row => {
    const f = fragrances.get(fragranceId);
    return { fragrance_id: fragranceId, fragrance: f?.name ?? 'Private fragrance', house: f?.brand ?? '', concentration: f?.concentration ?? '', family: f?.family ?? '' };
  };
  for (const b of items<Bottle>(snapshot, 'bottle'))
    rows.push({ record_type: 'item', record_id: b.id, ...identity(b.fragranceId), format: b.format, size_ml: b.size, fill_pct: b.remaining,
      finished: b.finished ? 'yes' : 'no', price: b.price, currency: b.currency, purchased: b.purchased, opened: b.opened, batch: b.batch,
      acquired_from: b.acquiredFrom, shelf: b.shelfId ? shelves.get(b.shelfId) ?? b.shelfId : undefined, notes: b.packaging });
  for (const w of items<Wear>(snapshot, 'wear'))
    rows.push({ record_type: 'wear', record_id: w.id, ...identity(w.fragranceId), date: w.date, rating: w.rating, occasion: w.occasion,
      longevity_h: w.longevity, projection: w.projection, trail: w.trail, notes: w.notes });
  for (const l of items<ListEntry>(snapshot, 'list'))
    rows.push({ record_type: 'list', record_id: l.id, ...identity(l.fragranceId), list_status: l.status, decision: l.decision, rating: l.rating, notes: l.notes });
  // A byte-order mark keeps accents readable when the sheet is opened in Excel.
  return `\uFEFF${[COLUMNS.join(','), ...rows.map(row => COLUMNS.map(column => cell(row[column])).join(','))].join('\r\n')}\r\n`;
}

// A small state machine rather than split(','): notes regularly contain commas,
// quotes and newlines, and splitting first would corrupt those rows.
function csvRows(input: string): string[][] {
  const source = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') { value += '"'; i++; } else quoted = false;
      } else value += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(value); value = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(value); value = '';
      if (row.some(part => part.trim() !== '')) rows.push(row);
      row = [];
    } else value += ch;
  }
  if (quoted) throw new Error('The spreadsheet has an unclosed quoted field.');
  if (value !== '' || row.length) {
    row.push(value);
    if (row.some(part => part.trim() !== '')) rows.push(row);
  }
  return rows;
}

// Import the same flat sheet the app exports. Unknown fragrance IDs become
// private fragrances, so a sheet stays meaningful after a catalog change.
export function parseLibraryCsv(input: string, catalog: Fragrance[]): Snapshot {
  const rows = csvRows(input);
  if (rows.length < 2) throw new Error('The spreadsheet has no data rows.');
  const positions: Record<string, number> = {};
  rows[0].forEach((name, index) => { positions[name.trim().toLowerCase()] = index; });
  for (const required of ['record_type', 'fragrance_id']) {
    if (positions[required] === undefined) throw new Error(`The spreadsheet is missing the ${required} column.`);
  }

  let snapshot = emptySnapshot();
  const known = new Map(catalog.map(f => [f.id, f]));
  const shelves = new Map<string, string>();
  const seen = new Set<string>();
  const reserved = new Set(['__proto__', 'prototype', 'constructor']);

  const read = (row: string[], name: string) => {
    const index = positions[name];
    return index === undefined ? '' : (row[index] ?? '').trim();
  };
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
  const number = (row: string[], name: string) => {
    const raw = read(row, name);
    if (!raw) return undefined;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) throw new Error(`“${raw}” is not a number in ${name}.`);
    return parsed;
  };
  const safeId = (id: string) => {
    if (!id || id.length > 200 || reserved.has(id)) throw new Error('A record ID in the spreadsheet is invalid.');
    if (seen.has(id)) throw new Error(`The spreadsheet repeats the record ID “${id}”.`);
    seen.add(id);
  };
  const privateFragrance = (id: string, row: string[]): Fragrance => ({
    id,
    name: read(row, 'fragrance') || 'Private fragrance',
    brand: read(row, 'house') || 'Unknown house',
    concentration: read(row, 'concentration') || 'Eau de parfum',
    summary: 'Imported from a spreadsheet.',
    family: read(row, 'family') || 'Uncategorized',
    notes: [],
    noteStructure: 'key',
    sizes: [],
    color: '#7f9696',
    source: 'CSV import',
    sourceStatus: 'private',
    packaging: 'Imported from a spreadsheet',
    seasons: [],
    occasions: [],
  });

  for (let line = 1; line < rows.length; line++) {
    const row = rows[line];
    const type = read(row, 'record_type').toLowerCase();
    if (!['item', 'wear', 'list'].includes(type)) throw new Error(`Row ${line + 1}: record_type must be item, wear or list.`);
    const fragranceId = read(row, 'fragrance_id');
    if (!fragranceId || fragranceId.length > 200 || reserved.has(fragranceId)) throw new Error(`Row ${line + 1}: fragrance_id is missing or invalid.`);
    if (!known.has(fragranceId)) {
      const fragrance = privateFragrance(fragranceId, row);
      snapshot = edit(snapshot, 'fragrance', fragrance, fragranceId);
      known.set(fragranceId, fragrance);
    }
    const id = read(row, 'record_id') || `${type}-${uid()}`;
    safeId(id);
    if (snapshot.records[id]) throw new Error(`Row ${line + 1}: record ID “${id}” collides with another record.`);

    if (type === 'item') {
      const format = read(row, 'format').toLowerCase();
      if (!['bottle', 'sample', 'decant'].includes(format)) throw new Error(`Row ${line + 1}: format must be bottle, sample or decant.`);
      const size = number(row, 'size_ml');
      const fill = number(row, 'fill_pct');
      if (size === undefined || size <= 0) throw new Error(`Row ${line + 1}: size_ml must be greater than zero.`);
      if (fill === undefined || fill < 0 || fill > 100) throw new Error(`Row ${line + 1}: fill_pct must be between 0 and 100.`);
      const price = number(row, 'price');
      if (price !== undefined && price < 0) throw new Error(`Row ${line + 1}: price cannot be negative.`);
      const purchased = read(row, 'purchased');
      const opened = read(row, 'opened');
      if (purchased && !validDate(purchased)) throw new Error(`Row ${line + 1}: purchased must be YYYY-MM-DD.`);
      if (opened && !validDate(opened)) throw new Error(`Row ${line + 1}: opened must be YYYY-MM-DD.`);
      const batch = read(row, 'batch');
      const acquired = read(row, 'acquired_from');
      if (batch.length > 60 || acquired.length > 60) throw new Error(`Row ${line + 1}: batch and acquired_from must be 60 characters or fewer.`);
      const shelfName = read(row, 'shelf');
      let shelfId: string | undefined;
      if (shelfName) {
        shelfId = shelves.get(shelfName);
        if (!shelfId) {
          shelfId = `shelf-${uid()}`;
          snapshot = edit(snapshot, 'shelf', { name: shelfName }, shelfId);
          shelves.set(shelfName, shelfId);
        }
      }
      const currency = (read(row, 'currency') || 'USD').toUpperCase();
      if (currency.length !== 3) throw new Error(`Row ${line + 1}: currency must be a three-letter code.`);
      const bottle: Bottle = {
        fragranceId,
        format: format as Bottle['format'],
        size,
        remaining: fill,
        currency,
        finished: fill === 0 || read(row, 'finished').toLowerCase() === 'yes',
        packaging: read(row, 'notes') || 'Imported item',
        ...(price !== undefined ? { price } : {}),
        ...(purchased ? { purchased } : {}),
        ...(opened ? { opened } : {}),
        ...(batch ? { batch } : {}),
        ...(acquired ? { acquiredFrom: acquired } : {}),
        ...(shelfId ? { shelfId } : {}),
      };
      snapshot = edit(snapshot, 'bottle', bottle, id);
    } else if (type === 'wear') {
      const date = read(row, 'date');
      const rating = number(row, 'rating');
      if (!date || !validDate(date)) throw new Error(`Row ${line + 1}: date must be YYYY-MM-DD.`);
      if (rating === undefined || rating < 1 || rating > 5) throw new Error(`Row ${line + 1}: rating must be between 1 and 5.`);
      const longevity = number(row, 'longevity_h');
      if (longevity !== undefined && (longevity < 0 || longevity > 72)) throw new Error(`Row ${line + 1}: longevity_h must be between 0 and 72.`);
      const wear: Wear = {
        fragranceId,
        date,
        rating,
        occasion: read(row, 'occasion') || 'Everyday',
        notes: read(row, 'notes'),
        ...(longevity !== undefined ? { longevity } : {}),
        projection: read(row, 'projection'),
        trail: read(row, 'trail'),
      };
      snapshot = edit(snapshot, 'wear', wear, id);
    } else {
      const status = read(row, 'list_status').toLowerCase();
      if (!['wishlist', 'sampling', 'tested'].includes(status)) throw new Error(`Row ${line + 1}: list_status is invalid.`);
      const decision = read(row, 'decision').toLowerCase();
      if (decision && !['undecided', 'buy', 'pass'].includes(decision)) throw new Error(`Row ${line + 1}: decision is invalid.`);
      const rating = number(row, 'rating');
      if (rating !== undefined && (rating < 0 || rating > 5)) throw new Error(`Row ${line + 1}: rating must be between 0 and 5.`);
      const entry: ListEntry = {
        fragranceId,
        status: status as ListEntry['status'],
        notes: read(row, 'notes'),
        ...(decision ? { decision: decision as NonNullable<ListEntry['decision']> } : {}),
        ...(rating !== undefined ? { rating } : {}),
      };
      snapshot = edit(snapshot, 'list', entry, id);
    }
  }
  return snapshot;
}
