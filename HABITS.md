# Habits, reminders and friends

What brings people back to KOLONE, where each part lives, what could go wrong and
where to look. The aim is a habit that is useful. No streaks, no guilt, and every
reminder can be turned off.

## Map

| Feature | App | Server | Stored |
|---|---|---|---|
| Morning pick, nightly question, Friday alert | `public/habits.js`, `public/sw.js` | `worker/habits.js`, `vercel/push.mjs` | `habits/reminders` |
| Nightly check-in | `checkinCard`, `answerWear` | none | `feel` on the wear, in the collection |
| Friday drop | `planDrop`, `openDrop` | `/api/catalog`, mode `drop` | this device: `drop`, `dropHistory` |
| Your taste | `tasteLead` opens Profile | none | nothing, always counted fresh |
| What we learned about a bottle | `learned` in `public/habits.js` | none | nothing, always counted fresh |
| Local weather | `public/weather.js` | `vercel/weather.mjs` | this device: `weatherPlace`, `weather` |
| Shelf gaps | `public/gaps.js` | `/api/catalog`, mode `drop` with a season | this device: `gap`, `gapRest` |
| Bottle levels | `bottleLevel` in `public/rotation.js` | none | `left`, `asOf`, `sprays` on the bottle, usual `sprays` in the collection |
| Monthly recap | `public/recap.js` | none | nothing, drawn on the device |
| Friends | `public/friends.js` | `worker/friends.js` | `friends/people/*`, `friends/links/*` |

`worker/*.js` files are joined into one script by `scripts/build.mjs`, so they share
names. `internal` in `worker/index.js` is what the outer server may call. It is not
reachable by request.

## How a reminder gets sent

1. The person taps Turn on. The phone asks permission and creates a subscription.
2. The phone ranks the shelf for any, warm, cool and rainy weather. It sends four
   short lists of ids and names, plus today's wear. The server never needs the
   collection, so this works with backup off.
3. Vercel's free plan runs a job once a day at most and allows 100 jobs. The build
   registers 24, one per UTC hour. Each calls `/api/tick`.
4. `/api/tick` works out each person's local hour, picks a message with
   `messageFor`, encrypts it and hands it to their phone's push service.
5. Tapping it opens a screen through `arrive()`. Nothing is logged without a tap.

Jobs run at any minute inside their hour, so the app says "around 8 AM". Vercel does
not retry a missed job. Previews never run jobs, only production does.

iPhone only allows reminders for a site added to the Home Screen. `reminderBody`
explains that. The Home Screen copy has its own sign-in.

## How answers change picks

- `wearMoods` adds up nightly answers. Old ones fade by half every 120 days.
- `tasteProfile` lets them nudge a star rating slightly, never flip it. An unrated
  scent moves more, because the answer is the only opinion there is.
- `rotationOptions` uses them for What to Wear. Answers from the same kind of weather
  count 1.6 times. See RECOMMENDATIONS.md for the rest.

There are no levels or percentages for taste. People are not meant to finish it.

## What we learned about a bottle

`learned` compares answers in one situation with answers outside it. It needs five on
each side and a clear gap, or it says nothing. Weather and occasion are only known when
someone picks them on Home that day. Weekends are always known.

## What to Wear changes daily

`wearLeads` keeps, on this device, which bottle led on each of the last 14 days.
`rotationOptions` ranks a recent leader lower and never leads with the same bottle twice
in a row, unless nothing else comes close to suiting the day.

## Local weather

It lives in What to Wear, never in a card of its own. Off until someone taps Use my
weather. The phone rounds the place to about 11 km and
keeps it on that device. `todayContext` is the one place that decides what today is
like. Nothing is set by hand. The free Open-Meteo service is for non-commercial use
only, so KOLONE needs their paid plan before it charges anyone or earns from links.

## Shelf gaps

`shelfGap` speaks only with four or more bottles, all of them with known notes. The
three picks hold until Friday. "I don't need one" hides that season for good.

## Bottle levels

A bottle stores what someone last typed and the day. Every wear after that takes
`sprays` x 0.1 ml off when the level is shown. Nothing is saved per wear, so undo,
a backdated wear or a second device can't break it. The estimate stops at 1%, because
0% hides a bottle from What to Wear and only a person should decide that.

## Security rules

Check this list before changing any of these files. `scripts/habits-test.mjs` tests
most rows and `scripts/quality.mjs` tests names and ids in the app. The logging rule
has no test, so check it by eye.

| Risk | What stops it | Where |
|---|---|---|
| Using our server to reach other addresses | Only HTTPS to four push services, exact host names, no port or login. Checked when saved and again before sending | `pushHost` |
| Another site acting for a signed-in person | Same origin, a custom header, and the account id of the open tab must all match | `appBody`, `route` |
| Reading someone else's reminders | Records are keyed by the signed-in account. Subscriptions are never sent back | `reminders` |
| A shared phone getting the last person's reminders | A device belongs to one account at a time. Signing out removes it | `reminders`, `signedOut` |
| Strangers running the job | The address holds a token made from `KOLONE_SECRET`, compared in constant time, and only works in its own hour | `allowedTick` |
| Finding people | No search and no directory. Links hold 80 random bits, work once and last a week. Guessing is limited | `friends.js` |
| Seeing a card after being removed | Both people must list each other, checked on every read | `friends` GET |
| Leaking account names | Friends know each other by random id only | `newPerson` |
| Code hidden in a name | Control characters are dropped on the server. The app escapes every name and checks every id | `label`, `esc`, `wearingToday` |
| Tracking location | Off unless asked for. Rounded to about 11 km on the phone and again on the server | `roughPlace`, `cleanSettings` |
| Data left behind | Deleting online data, or the owner removing someone, also clears reminders and friends | `eraseOnline`, `forgetPerson` |
| Secrets in logs | Log error types and status codes only. Never endpoints, names or codes | everywhere |

Friends can see a display name, today's scent and up to 40 taste words. Adding a field
to `cleanCard` shares it with everyone's friends, so think twice.

Push services see that a message was sent, not what it says. Weather requests carry
the rounded area and nothing about the person.

## Keys and settings

There is nothing to add in Vercel. The push keys and the job token are made from
`KOLONE_SECRET`. Changing it signs everyone out and breaks existing subscriptions.
The app notices the new key when someone turns reminders on again.

Open-Meteo's free weather service is for noncommercial use and asks for credit. Get a
paid plan or another source before charging money.

## When something is wrong

| Symptom | Look at |
|---|---|
| Nobody gets reminders | Vercel, Settings, Cron Jobs should list 24. The log should show `Reminder job ran` about once an hour. A 404 means the token or hour did not match, usually because the secret changed without a new deploy |
| One person gets none | Their phone's notification settings, then Settings, Reminders in the app. On iPhone, is it opened from the Home Screen? |
| `Push failed 403` | The keys changed. They turn reminders off and on |
| `Push failed 429` or `5xx` | The push service is busy. The next day's reminder is not affected |
| `Reminder skipped` | One stored record is damaged. The others were still sent |
| Wrong hour | The saved time zone. Changing any reminder setting updates it |
| Suggests an odd scent | Run `reminderPlan()` in the browser console to see the lists the phone sends |
| Drop never appears | `planDrop()` needs at least three results. Check for heavy avoid lists |
| Friend missing | Both `friends/people` records must list each other and have a card |

Device keys for all of this start with `kolone.<account id>.`: `reminders`,
`reminderPlan`, `remindersLater`, `drop`, `dropHistory`, `friends`, `friendCard`.

## Limits

One stored object holds every reminder, which keeps storage reads low on the free
plan. It suits hundreds of people. Past roughly a thousand, split it by hour.

## The wear moment

`public/moment.js` draws the full screen that follows "Wear today" and the "On you now" card on Home.

- It plays after "Add to shelf" and after "Wear today". It shows the name, the brand and the date.
- `dingInto()` makes the ding with Web Audio. It mixes with music, respects the silent switch where the browser allows, and can be turned off in Settings.
- `drawMoment()` makes the 1080 by 1920 card for Share, on the device. Nothing is uploaded.
- `wearLine()` picks one true sentence from the diary. Nothing is estimated or stored.
- `wearStory()` names the listed notes by stage. Stage times are typical, not measured, so the wording stays loose.
- A wear now carries `at`, the time it was logged. Older wears have none, and Home shows their diary line instead.
- The picture is one WebGL shader, `filmLight`. Catalog photos were shot on white, so it multiplies the photo by the room's light, which makes glass show the room. The light behind drifts, but nothing sweeps across the bottle, because the photo is flat. It stops drawing after nine seconds. Without WebGL or a photo, the name and line still show.
- No points, streaks or confetti. It should feel like a good journal, not a game.

## Logging a wear

`public/log.js` is the plus button. It opens over any screen, lists the shelf and samples with the likeliest bottle first, and logs on one tap. `likelyWears()` sets the order.

- Yesterday or any earlier day can be filled in too. Those wears have no time or weather, plays no moment and yesterday's brings back "How was it?" on Home.
- Tapping a marked bottle again takes the wear off.
- With an empty shelf, plus goes straight to search.

## Adding to a list

`go('Add', list)` opens the Add screen for Shelf, Samples or Wishlist. `addTo` is the list and `addFrom` is where Back returns. The plus on each row calls `quickAdd()`, which keeps the search and scroll position, so several can go in one after another.
