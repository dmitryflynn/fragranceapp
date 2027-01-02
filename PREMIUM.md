# Premium

The screens are built and the AI is connected for testing. Payments are not. Only the owner account sees any of it, because `premiumVisible()` in `public/premium.js` checks the owner flag that the server sends.

| File | What it holds |
|---|---|
| `public/premium.js` | Plans, who has Premium, monthly limits, the offer, welcome, manage, switch, cancel and gift screens |
| `public/advisor.js` | Ask KOLONE, "Should I buy this?", layering, bottle scan, monthly letter |
| `public/memories.js` | One line saved on a wear, brought back a year later |
| `public/premium.css` | Styles for all of it, plus the Add screen rows |

## The look

`premiumRoom()` in `public/premium.js` is the dark room the Premium tools open in, except Ask KOLONE and the bottle scan. `words()` swaps the text and `light()` swaps the bottle, or two side by side. Managing, switching, canceling and gifts share one `accountRoom()`, where the member's card stays put and only the words change. The ways in are deliberately quiet. Each is one small line with `premiumMark()`, the O from the logo, in the app's own colors (`premiumDoor`). Ask KOLONE sits inside the wear card on Home and never gets a card of its own. It opens as a plain chat on the app's own page (`openAsk`), because asking should be as quick as texting. Its ideas are optional and leave after the first message. The dark room starts only after a tap.

## Try it

Settings, Premium, "Preview as" switches between Free, Trial, Trial with 3 days left, Member, Canceled, Card failed and Ended. It also clears the monthly counts. Joining moves the preview to Member and charges nothing.

## The AI

`public/advisor.js` runs KOLONE's own rules first, then asks `/api/ai` for a better answer. The route is in `vercel/ai.mjs`, and `ai/README.md` explains it. If the AI is off, slow, down or breaks a rule, people see the rules' answer.

| Tool | The rules do | The AI does |
|---|---|---|
| `answerTalk` | Pick, go lighter or bolder, move on, and say when it can't answer (`ownTalk`) | Hold the conversation about their whole shelf, what to buy and fragrance in general |
| `buyVerdict` | Decide yes, sample or skip | Writes the reason |
| `layerPair` | Choose the pair and the order | Says why they work |
| `monthLetter` | Collect the facts and a plain letter | Writes the letter once, then it is kept on the phone |
| `readBottles` | Match labels to the catalog | Reads the labels in the photo |

The scan opens the camera at once and shows its result in a plain tray. Keep it that way: no intro screen, no dark room.

A sample often shows only its house. The scan then lists it without a name and offers that house's best known scents, and a second photo with the name turned up fills it in. "Not for resale", "tester" and "sample" are cut from a label before matching (`labelNoise`). Dim photos are brightened on the phone before they are sent. A panorama is read in overlapping pieces, and a photo whose labels were read is not read again when only the catalog failed.

Two labels are one bottle only when they say the same thing (`sameLabel`). An unsure label whose best guess is already in the list stays as a question, so no bottle disappears.

The scan is only as good as its matching. `matchLabel` in `public/search.js` turns a label into catalog bottles: short house names (YSL), misread letters, a strength like Eau de Parfum, and a brand and name read the wrong way round. A bottle goes straight into the list to add only when the label was readable and one bottle clearly fits. Everything else is offered with the label's own words, and anything the catalog lacks can be added by name. The scan also says whether each one is a full bottle or a sample, and one tap on the row changes it. Bottles go to the shelf, samples to Samples. Who a scent is for (`forWhom`) decides between two with one name, lines and perfumers that houses print are in `houseLines`, and short names on decants are in `decantNames`. Test new label problems in `scripts/recommendation-test.mjs`.

A conversation counts as one question, on its first answer, with up to 12 messages. It is kept in memory for two hours and never saved. The app sends the last few turns, the shelf, their taste, KOLONE's current suggestions and any fragrance they named (`namedScents`).

Messages about self harm, abuse or danger are caught on the phone by `needsCare`, before anything is sent, and show `careWords()`. They are never counted.

Settings, Premium, "Test the AI" asks one made-up question and says which model answered, or what is wrong.

## Adding payments

Fill in `startCheckout`, `openBilling` and `endRenewal` in `public/premium.js`. Then:

1. The server decides who is a member and sends it with the session. `membership()` reads that instead of the preview.
2. The server counts monthly use. The counts on the phone are only for drawing.
3. A plan change waits in `next` until the renewal day, and joining during a trial waits in `starts`. Switching plans, resuming and gifts change the preview directly today. Send them through the payment company.
4. Remove the "Preview as" switch and make `premiumVisible()` return true.
5. Add links to the terms and privacy pages on the offer.

## Rules

- Never charge for logging, the shelf, or reading what someone already saved.
- No countdowns, no fake discounts. Canceling takes two taps.
- Premium never appears while logging or during the wear moment.
