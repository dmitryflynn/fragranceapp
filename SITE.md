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
- `shot.bin` is one long 3D shot of 449 pictures, packed as a video stream (H.264). `shot-small.bin` is the same with a little less detail, for touch screens. `shot-tall.bin` is for a phone held upright. It holds only a strip 864 pixels wide that follows the subject, because that is all such a window shows. Its header has a list `x` saying where each strip was cut from.
- `s000.webp`, `s008.webp` and so on are every eighth picture on its own, for browsers that cannot unpack the stream.

## How the scrolling works

The page is very tall, the picture stays put, and scrolling moves time. The script turns the scroll position into a moment between 0 and 28, picks the picture for it and draws it with WebGL. Scrolling up plays it backwards.

- The stream is unpacked with WebCodecs, which uses the chip that plays films. That is what keeps a phone smooth. The file starts with four bytes giving the length of a small JSON header, then the header (codec, size, group length, bytes per picture), then the pictures.
- Every eighth picture stands on its own, so the page can start anywhere and run backward.
- A few pictures around the current moment are kept on the graphics chip. They go there straight from the video chip. Do not put a 2D canvas in between. On an iPhone 14 that held the whole page to about seven pictures a second.
- A touch device that still falls behind is asked for less: fewer pixels first, then every second picture, then every fourth (`pace` in the script).
- Open `kolone.app/#speed` to see on the device itself how fast it is running. Send that when something stutters.
- In a fast fling only the first of each group is unpacked, so it keeps up.
- On a screen finer than about 2100 pixels, a mouse user gets a 3200 pixel picture (the `h` files) when the scrolling stops near a moment in `REST`.
- Browsers keep these files for a day. Raise `V` in the script whenever they change.
- The words live in the page, not in the pictures. Each `.say` has a `data-t` with four moments: starts to appear, fully there, starts to leave, gone.
- `SPOT` says where the subject stands at each moment, so a tall window can crop around it.
- People who ask for less motion get resting moments only. People who ask to save data get every eighth picture.

## The pictures

Every bottle, house and scent name is made up for KOLONE. The phone screens are the real app with those bottles in it. That is on purpose, so nothing here depends on another company’s photos or names.

The pictures are 3D renders lit by photographed skies from [Poly Haven](https://polyhaven.com/license), which are public domain.

## Changing it

- To take the page down, remove `site` from the `createApp` call in `vercel/index.mjs`. Every device then opens the app again.
- Search engines are still asked to stay away, because KOLONE is invite only. That is the `X-Robots-Tag` in `vercel/app.mjs`. Remove it for this page when you launch.
- `node scripts/site-test.mjs` checks who gets what, and that every file the page asks for exists.
