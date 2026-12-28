# The page about KOLONE

kolone.app opens two different things.

| Device | What `/` opens |
| --- | --- |
| Phone | The app, exactly as before. Signed out goes to sign in, a browser tab gets the Home Screen steps. |
| Computer or tablet | The page in `site/index.html`. |

The app is also at `/app`. That is where a computer goes after signing in, and where the page's button leads. It is the same app, not a copy.

## How it is decided

`onPhone` in `vercel/app.mjs` reads what the browser says it is. A few cases to know about:

- An iPad says it is a Mac, so it gets the page. So does a phone asking for its desktop version. Both can still sign in from there.
- Links with something after the `?` always open the app. Reminders use these.
- Friend links use a `#`, which never reaches the server. The first script on the page sends them to `/app`.
- An installed app also starts at `/`. The same script sees it is installed and opens `/app`.
- The page is sent with `Vary: User-Agent, Cookie`, so a cache cannot hand a phone the wrong one.

If someone has a sign-in cookie, the server adds `data-in` to the page and the button says Open KOLONE. That is only wording. `/app` still checks the session properly.

## Files

- `site/index.html` is the whole page. Styles and script are inside it, and it uses no libraries.
- `site/media` holds the pictures and the font. The build copies them out as plain files, so **anything in that folder is public**. Never put catalog data or other people's photos there.
- `sky-*.webp` are the empty sea and sky by day, in rain and at dusk, seen wide from one spot.
- `screen-*.webp` are the real app's screens. The ones ending in `0` are the same screen with the bottle gone. The `-bar` ones hold only what stays put, the clock and the tab bar.
- `phone-back.webp` is the back of the phone. `card*.webp` are the little cards that float beside it.
- `turn-*.bin` is one bottle turning all the way around, one picture for every degree, packed as a video stream (H.264). Color is in the top half, the cut-out shape in the bottom half. The ones ending in `-s` are smaller, for touch screens. `turn-all` holds the eleven shelf bottles side by side. `turn-few` is the same, smaller, for when they whirl. `turn-*.webp` is the first picture of each, shown until the stream is there.

## How the scrolling works

Nothing on the page is a film. An earlier version was one long shot cut into frames, and no number of frames made it feel smooth. Now the page works out where everything is for the exact point it is scrolled to, and draws that with WebGL. That is why there are no steps.

- The page is very tall, the stage stays put, and scrolling moves time from 0 to 28 beats. `PACE` says how much of the page each half beat gets, and a smooth curve runs through those points.
- The picture hangs from the scroll on a soft spring (`frame`), so a clicky mouse wheel still feels like one smooth pull. A trackpad gets a tighter spring (`grip`), because it is smooth already.
- `cameraAt`, `bottlesAt`, `phoneAt`, `screenAt` and `CARDS` say where everything is at a moment. The camera's path in `PATH` is time, place, what it looks at, and the speed of both.
- The sky and sea are looked up in one wide picture for every point of the window, so the view can move. Whatever stands on the water is drawn once more upside down, and the water's own ripples break it up.
- The phone is real geometry with the app's screen on it.
- A bottle is a flat cut-out that always faces the viewer. Only its turning uses pictures. The two nearest degrees melt into each other, so it turns without steps.
- The streams are unpacked with WebCodecs, which uses the chip that plays films. Twelve pictures make a group that can be unpacked on its own. Turning fast skips the ones in between.
- `Spin` keeps a bottle from turning past the pictures that are ready, or faster than `CAP` degrees a second. Without it the page can run at a steady 60 frames a second and still look laggy, because the pictures arrive late and the bottles jump. On a quick scroll a bottle turns less than the full amount, then eases to where it belongs.
- A bottle that is about to come on stage has its first pictures made ready (`NEED`, `ON`).
- Starting an unpacking chip costs a stutter. So all seven stage bottles have the same picture size and share one (`Chip`). It is fed a few pictures per turn, never a whole group at once. It is emptied only when there is nothing left to feed it, because that stops it for a moment.
- Pictures go straight from the video chip to the graphics chip. Do not put a 2D canvas in between. On an iPhone 14 that held the whole page to about seven pictures a second.
- A device that falls behind while scrolling gets fewer pixels (`pace` in the script). A computer gives up very little.
- Only the phone is drawn with smoothed edges (`finePhone`). Doing that to the whole window cost far more and changed nothing else.
- Big pictures are handed over in slices, and every kind of moment is drawn once in a corner while the page rests (`rehearse`), so nothing is prepared in the middle of a scroll.
- Open `kolone.app/#speed` to see on the device itself how fast it is running. Send that when something stutters.
- Browsers keep these files for a day. Raise `V` in the script whenever they change.
- The words live in the page. Each `.say` has a `data-t` with four moments: starts to appear, fully there, starts to leave, gone.
- `SPOT` says where the subject stands at each moment, so a tall window can crop around it.
- People who ask for less motion get no spring, no rain and still water. Without the video chip, or when someone saves data, the bottles don't turn and everything else is the same.

## The pictures

Every bottle, house and scent name is made up for KOLONE. The phone screens are the real app with those bottles in it. That is on purpose, so nothing here depends on another company’s photos or names.

The pictures are 3D renders lit by photographed skies from [Poly Haven](https://polyhaven.com/license), which are public domain.

## Changing it

- To take the page down, remove `site` from the `createApp` call in `vercel/index.mjs`. Every device then opens the app again.
- Search engines are still asked to stay away, because KOLONE is invite only. That is the `X-Robots-Tag` in `vercel/app.mjs`. Remove it for this page when you launch.
- `node scripts/site-test.mjs` checks who gets what, and that every file the page asks for exists.
