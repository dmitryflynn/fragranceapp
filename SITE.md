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
- `site/media` holds pictures, the film and the font. The build copies them out as plain files, so **anything in that folder is public**. Never put catalog data or other people's photos there.
- Wide photos have a `-tall` twin for screens that are taller than they are wide.
- `film.mp4` is a smaller copy of the ad, and `film.webp` is the still shown before it plays.

## The pictures

Every bottle, house and scent name is made up for KOLONE. The phone screens are the real app with those bottles in it. That is on purpose, so nothing here depends on another company’s photos or names.

The photos and the film are 3D renders lit by photographed skies from [Poly Haven](https://polyhaven.com/license), which are public domain. The music is played with recorded instruments that allow any use. The electric piano is [jRhodes3d by Jeff Learman](https://github.com/sfzinstruments/jlearman.jRhodes3d). The drums, bass guitar and finger snaps are public domain (Virtuosity Drums, Black And Blue Basses, and the Sonic Pi samples).

## Changing it

- To take the page down, remove `site` from the `createApp` call in `vercel/index.mjs`. Every device then opens the app again.
- Search engines are still asked to stay away, because KOLONE is invite only. That is the `X-Robots-Tag` in `vercel/app.mjs`. Remove it for this page when you launch.
- `node scripts/site-test.mjs` checks who gets what, and that every file the page asks for exists.
