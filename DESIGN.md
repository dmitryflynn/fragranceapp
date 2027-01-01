# How KOLONE should look

`public/calm.css` loads last and decides how every card looks. Change it there, not screen by screen.

1. **One card.** White on a soft page in light mode, one step lighter than the page in dark. No outlines. If a section isn't a photo or a heading, it sits in a card.
2. **One idea per card.** A heading, one thing to read, at most one main button.
3. **Plain labels.** Sentence case, 14px, gray. No small capitals.
4. **Big numbers, small units.** Use `bigNumber`, with the unit in `<small>`.
5. **Color means something.** It belongs to photos and accord bars (`accordShade` in `public/detail.js`). Buttons are never blue. The main one is near black in light mode and soft white in dark (`--selected`). A choice already made, like Sample ✓, stays gray beside it.
6. **Quiet buttons** (`chip`) are white on the page and gray inside a card, so they always show.
7. **Controls answer a finger.** They go down at once and come back with a little spring (`--spring`). Scrolling down folds the tabs into one button and brings in Ask KOLONE. Scrolling up unfolds them. The fold only moves and fades finished layers (transform and opacity), never a width or a blur, because it runs while the page scrolls. The highlight slides, on the tabs and on every switch. The header stays, blurs what passes under it, and takes the page's title once that has scrolled away. Glass is only for what floats, never for cards.
   **Motion is otherwise small.** Bars fill once. A new pick settles onto the water once. Cards give slightly under a finger. All of it stops when the phone asks for less motion.
8. **The background runs to the very top of the phone**, behind the clock. iPhone decides this when the icon is added, from a tag set in `public/index.html` and `vercel/install.mjs`. The tag has to be in the page as it is served. An icon added without it shows a flat strip there, so `html[data-clock=strip]` fades the page out of the strip's color. Anything pinned to the top needs `env(safe-area-inset-top)`.
9. **Premium stays quiet** until it is opened. See `PREMIUM.md`.
10. **Someone's own words are never small.** A memory sits on the page in large type, with no box.
11. **A fragrance page opens on its photo**, edge to edge and behind the clock, in that bottle's own color.
12. **Features live where they are used.** Weather, plans and reminders sit on What to Wear. Weather and plans are read, never set by hand. Nothing useful gets a card with an X.
13. **Lists stay clean.** Editing and removing happen in a sheet, not with buttons on every row.
14. **Nothing floats, except the dock.** The tab bar, Ask KOLONE, the plus and its menu are glass over the page (`.glass` in `calm.css`, `public/dock.js`). Everything else keeps to this: A feature opens as a full page with a back arrow. A quick choice is a tray on the bottom edge, swiped away. Never a card in the middle with an X. Use `present()` or `sheet()` in `public/surface.js`.
15. **One hero per page.** Home opens on today's bottle, a fragrance page on its photo, Profile on the taste line. One bright button on screen at a time. The rest are gray or plain words.
16. **The bottle carries you.** Tapping a photo grows it into its page and Back returns it (`grow` in `public/app.js`). Never add a second animation on top.
17. **Say a number once.** If the month poster has it, no tile repeats it.

To add a new kind of card, add its class to the first list in `calm.css`.
18. **One color per bottle.** The glow behind a bottle comes from its own photo and is the same on every screen. Opening it never changes the color.
19. **One sea.** The bottle that leads Home or a fragrance page stands on the same still water as the ad and kolone.app, and so does the sign-in page. `public/sea.js` draws it. The sky means something: it is the real weather at that hour (clear, clouds, overcast, fog, rain, storm or snow), and an open sky turns to dawn, dusk or night. Only one bottle per page stands on it.
   It is shot like a perfume campaign. The distance is out of focus, the horizon dissolves into haze, a soft light stands behind the bottle and the corners fall off. No moon, stars or hard horizon line. Skies and water start from photographs, never computer-made clouds. The bottle takes on the light of a dark scene (`standIn`). In light mode the picture ends in a clean edge, because fading a dark sea into a white card makes gray. Snow and rain fall in layers, some in front of the bottle.
   The first frame already has the scene's colors (`seaPaint`), then the water, then the bottle. Nothing else may show in between. A new forecast fades in and never redraws the card. Each forecast brings tomorrow's along, so the first opening of a day starts with the right sky and pick. When the pick itself changes, the old picture stays until the new one is ready and then fades (`passOver` in `public/rotation.js`). The weather line names what is falling now, or says "Rain later", so it never disagrees with the sky.
20. **The scene is the plan.** When the calendar says where someone is going, the water shows it, at the hour of the plan and in that hour's weather. `planScenes` in `public/sea.js` decides, `public/sea-scenes.js` draws. Dinner has candles, a date adds petals, a party has fireworks, a concert, show or film has stage lights, a wedding has petals, a prom or graduation has lanterns, work and school have the skyline, a game has the stadium, a workout has mountains, a trip has islands, and brunch, lunch, coffee and friends have sails. A plan KOLONE keeps nameless, like a funeral, changes nothing. Discover and Profile only show the sky.
21. **Bottles stand on one line.** On Discover and the shelf each bottle is cut out, trimmed and set on a photographer's paper sweep: neutral, one soft light, no floor line, only a breath of the bottle's own color. Never a pastel tile. A photo that can't be cut out keeps the studio light.

22. **Tools are quick.** The bottle scan and the scent map open on the camera with one plain tray, no intro. The scent map (`public/scentmap.js`) shows today's scents where they were sprayed. A tap anywhere on the skin places a scent exactly there, a drag or another tap moves it, and there are no preset places on the camera. The camera picture never leaves the phone and is never saved, only the name of the place and where on it. Without a camera the places are picked by name.
23. **A chosen note is a filter, not a search.** `exactNote` in `public/app.js` keeps scents made with that note, shows as the first chip on Discover and leaves the search box free to look inside it. Typing a note offers the same filter.
24. **Say what a list holds.** "What to wear" is always from the shelf. "Try something new" never is. On the Add page, scents they already have come last.
25. **When to wear is one line.** `seasonCurve` in `public/detail.js` draws the year from the real season scores, high where the scent fits. No tiles.
26. **A tray settles, then slides.** `present()` holds a tray still for three frames while the phone draws it and the page behind. Without that the slide starts with a jump, worst in Safari.
27. **The heart is an icon like the rest.** Same path and line weight everywhere (`icons.heart`), solid in the text color once saved. No red and no ring.
28. **Every tab has the same room around its word.** Tabs in the bar are as wide as their word plus an equal share, and the highlight takes the width of its tab.

## Keeping it smooth

- A frame of the water never measures the page and never repaints what stands still. `seaPlate` paints the sky and the light once per size and theme.
- Photos are cut out in `public/cutout.js`, off the main thread, and the shelf keeps its cut-outs for the next visit.
- The scent map's models run in a worker (`public/body-worker.js`), because one look takes longer than a frame. Marks glide between looks. Only a phone that can't do that runs them on the page, with fewer looks.
- Page changes use `element.animate`, so they keep moving while a page loads.
- No `:has()` on `html`, `body` or a card. While one of those is there, every photo that arrives makes the phone look at the whole shelf again. Give the element a class instead. `quality.mjs` checks this.
- The app ships as one script and one style sheet, named after what is in them (`scripts/pack.mjs`), so opening it doesn't ask for them again. `public/` stays the source.
- No blur behind something solid.
