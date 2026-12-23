# Making the free plan useful

The plan behind five changes to setup, picks, scores, Similar and What to Wear.
No recommendation uses crowd votes or ratings. Numbers come from simulated people,
so treat them as a guide until real testers confirm them.

## 1. Ask which scents people know

Why: accords alone say little. Five real opinions say a lot.

- Setup step 3 shows 36 famous bottles and a search box. Love, Like and Not for me
  save as 5, 4 and 2 stars, so nothing else had to learn a new kind of data.
- The review step is gone, so setup is still four steps.
- Anyone with fewer than five ratings sees the same picker on Home and scent pages.
- Code: `knownPicker`, `saveKnown` and `rateKnown` in `public/experience.js`.

## 2. Let a top pick rest for a week

Why: an old rule kept the lead within two points of the best fit, which forced the
same scent back. Now last week's leads and their reissues are left out completely.
If filters leave nothing else, a repeat is allowed.

- Code: `recommendations` in `public/search.js`. History is kept per device.

## 3. Mix easy to find with discoveries

Why: over half of picks were too obscure to go and smell.

- `public/stock.js` is our own list: about 240 well-known scents, plus houses with
  wide distribution, where only releases since 2018 count.
- Two shortlists feed the page. Slots alternate between them, as long as the
  findable scent is within 10 points of the best alternative.
- Undated records and limited editions rank lower.
- Later: replace `shopEase()` with stock from a store feed.

## 4. Scores that mean something

Why: common notes pushed almost everything above 50.

- The build ships about 60 well-known scents as a yardstick. What the middle one
  would earn is taken off, so 50 means average for that person. Narrow results are
  stretched by up to 2.2 times, and a curve keeps very high scores rare.
- Until someone has five ratings the app says "Still learning" and shows no number.
- The breakdown on a scent page still adds up to the score.
- Code: `yardstick` and `evaluateFit` in `public/model.js`. `fastFit` in
  `public/search.js` repeats the same math for speed, and tests hold them together.

## 5. Similar and What to Wear

Similar: a dozen formula changes were tested and none helped, because note lists do
not show which scents get compared in real life. So `comparedGroups` in
`public/stock.js` lists known comparisons by hand and those come first. Every other
slot favors something findable. Add a line to that list to teach it a new one.

What to Wear: `dayFit` in `public/intelligence.js` scores a bottle's season
character against the weather, and its main accords against the occasion. Bad
matches now lose points. With no weather chosen, the season gives a small nudge.

## Checks

`npm test` covers the week of rest, the two and two mix, centered scores, known
comparisons, weather direction and hidden scores. `node scripts/discovery-bench.mjs`
checks 30 days of variety.
