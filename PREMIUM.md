# Premium

The screens are built. Payments and AI are not. Only the owner account sees any of it, because `premiumVisible()` in `public/premium.js` checks the owner flag that the server sends.

| File | What it holds |
|---|---|
| `public/premium.js` | Plans, who has Premium, monthly limits, the offer, welcome, manage, switch, cancel and gift screens |
| `public/advisor.js` | Ask KOLONE, "Should I buy this?", layering, bottle scan, monthly letter |
| `public/memories.js` | One line saved on a wear, brought back a year later |
| `public/premium.css` | Styles for all of it, plus the Add screen rows |

## The look

`premiumRoom()` in `public/premium.js` is the dark room every tool opens in. `words()` swaps the text and `light()` swaps the bottle, or two side by side. Sheets with the class `lounge` (manage, cancel, gift, scan) keep the same colors. On Home, Ask KOLONE is `askScene()`, a still of the room with a row of their own bottles from `shelfRow()`. Other ways in use `premiumDoor`. All of them carry `premiumMark()`, the O from the logo.

## Try it

Settings, Premium, "Preview as" switches between Free, Trial, Trial with 3 days left, Member, Canceled, Card failed and Ended. It also clears the monthly counts. Joining moves the preview to Member and charges nothing.

## Adding the AI

Replace the inside of these five functions in `public/advisor.js`. Keep what they return.

| Function | Returns |
|---|---|
| `askKolone(text, {lean, than})` | `[{id, why}]`, best first, only ids from the shelf. `lean` is lighter or bolder than the bottle `than` |
| `buyVerdict(id)` | `{verdict: 'yes' or 'sample' or 'skip', why, near}` |
| `layerPair(id)` | `{first, then, leans}` or null |
| `readBottles(photo)` | `{found: [{id, sure}]}`. Drop `example`, which marks the made-up results |
| `monthLetter()` | `{key, month, lines, lead, forgotten}` or null |

Today they use KOLONE's own rules, so the reasons are real. Keep those rules as the shortlist the AI picks from and as the backup. The calls go through the server, never straight from the phone. They must never see store or commission data, and a test checks that.

## Adding payments

Fill in `startCheckout`, `openBilling` and `endRenewal` in `public/premium.js`. Then:

1. The server decides who is a member and sends it with the session. `membership()` reads that instead of the preview.
2. The server counts monthly use. The counts on the phone are only for drawing.
3. Switching plans, resuming and gifts change the preview directly today. Send them through the payment company.
4. Remove the "Preview as" switch and make `premiumVisible()` return true.
5. Add links to the terms and privacy pages on the offer.

## Rules

- Never charge for logging, the shelf, or reading what someone already saved.
- No countdowns, no fake discounts. Canceling takes two taps.
- Premium never appears while logging or during the wear moment.
