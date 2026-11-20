import { Bottle, Fragrance, ListEntry, Snapshot, Wear, items } from './domain';

// Grounded in the sampling evidence in artifacts/niche-research.md §2.3:
// 2 ml ≈ 30 sprays, 5 ml ≈ 75, 10 ml ≈ 150, at 3–4 sprays a day. The app uses
// the conservative end of that range and labels the result as an estimate.
export const SPRAYS_PER_ML = 15;
export const DAILY_SPRAYS = 3;
export const DECISION_AFTER_DAYS = 21;
export const NEARLY_DONE_SPRAYS = 30;

export type RotationStage = 'decide' | 'nearly-done' | 'wear' | 'unopened';

export type RotationEntry = {
  bottle: Bottle & { id: string };
  fragrance?: Fragrance;
  daysOpen?: number;
  spraysLeft: number;
  wearsLeft: number;
  lastWorn?: string;
  rating?: number;
  decision?: ListEntry['decision'];
  stage: RotationStage;
  stageLabel: string;
  ageLabel: string;
  reason: string;
};

const parseDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;

export function daysSince(opened: string, today: string): number | undefined {
  const start = parseDay(opened);
  const end = parseDay(today);
  if (Number.isNaN(start) || Number.isNaN(end)) return undefined;
  return Math.round((end - start) / 86_400_000);
}

const ageLabel = (days: number | undefined) => days === undefined
  ? 'No open date'
  : days < 0
    ? 'Open date is in the future'
    : days === 0
      ? 'Opened today'
      : `Opened ${days} ${days === 1 ? 'day' : 'days'} ago`;

const spraysFor = (bottle: Bottle) => Math.max(1, Math.round(bottle.size * (bottle.remaining / 100) * SPRAYS_PER_ML));
const wearsFor = (sprays: number) => Math.max(1, Math.round(sprays / DAILY_SPRAYS));

export function sampleRotation(snapshot: Snapshot, catalog: Fragrance[], today = new Date().toLocaleDateString('en-CA')): RotationEntry[] {
  const fragrances = new Map(catalog.map(f => [f.id, f]));
  const wears = items<Wear>(snapshot, 'wear');
  const lists = items<ListEntry>(snapshot, 'list');
  return items<Bottle>(snapshot, 'bottle')
    .filter(b => b.format !== 'bottle' && !b.finished && b.remaining > 0)
    .map(bottle => {
      const fragranceWears = wears.filter(w => w.fragranceId === bottle.fragranceId).sort((a, b) => b.date.localeCompare(a.date));
      const fragranceLists = lists.filter(l => l.fragranceId === bottle.fragranceId);
      const lastWear = fragranceWears[0];
      const list = fragranceLists.find(l => l.decision !== undefined) ?? fragranceLists.find(l => l.rating !== undefined);
      const rating = lastWear?.rating ?? list?.rating;
      const decision = list?.decision;
      const daysOpen = bottle.opened ? daysSince(bottle.opened, today) : undefined;
      const spraysLeft = spraysFor(bottle);
      const wearsLeft = wearsFor(spraysLeft);
      const hasDate = daysOpen !== undefined && daysOpen >= 0;
      const decide = hasDate && daysOpen >= DECISION_AFTER_DAYS && (rating ?? 0) >= 4 && !decision;
      const nearlyDone = spraysLeft <= NEARLY_DONE_SPRAYS;
      const stage: RotationStage = !hasDate ? 'unopened' : decide ? 'decide' : nearlyDone ? 'nearly-done' : 'wear';
      const stageLabel = stage === 'decide' ? 'Decide this week' : stage === 'nearly-done' ? 'About a week left' : stage === 'wear' ? 'In rotation' : 'No open date';
      const reason = !hasDate
        ? `Add the date you first sprayed it so its time in rotation is visible.${nearlyDone ? ` About ${spraysLeft} sprays remain.` : ''}`
        : decision === 'buy'
          ? 'You marked this as a bottle candidate. Finish the sample before buying; the full bottle is the last step in the sampling gate.'
          : decision === 'pass'
            ? 'You marked this as a pass. Finish it, share it, or clear it from your rotation.'
            : decide
              ? `Opened ${daysOpen} days ago and rated ${rating}/5. This is the week to decide: full bottle, another decant, or pass.`
              : nearlyDone
                ? `About ${spraysLeft} sprays left — roughly ${wearsLeft} wears at three sprays a day. Finish it and record a decision.`
                : `Opened ${daysOpen} ${daysOpen === 1 ? 'day' : 'days'} ago. Wear it before opening a newer sample.`;
      return {
        bottle,
        fragrance: fragrances.get(bottle.fragranceId),
        daysOpen,
        spraysLeft,
        wearsLeft,
        lastWorn: lastWear?.date,
        rating,
        decision,
        stage,
        stageLabel,
        ageLabel: ageLabel(daysOpen),
        reason,
      };
    })
    .sort((a, b) => {
      if (a.daysOpen !== undefined && b.daysOpen === undefined) return -1;
      if (a.daysOpen === undefined && b.daysOpen !== undefined) return 1;
      if (a.daysOpen !== undefined && b.daysOpen !== undefined && a.daysOpen !== b.daysOpen) return b.daysOpen - a.daysOpen;
      return a.spraysLeft - b.spraysLeft || a.bottle.id.localeCompare(b.bottle.id);
    });
}
