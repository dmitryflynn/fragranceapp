# KOLONE's AI

The server uses this folder through `vercel/ai.mjs`. Only the owner can reach it for now.

| File | What it does |
|---|---|
| `prompt.mjs` | What the AI is told, which model does each job, and the shape of each answer |
| `check.mjs` | Checks every answer. A bad one returns null and the app uses KOLONE's own rules |
| `../vercel/web.mjs` | Looks something up on the web when a question needs it |
| `cases.mjs` | Test questions, including tricks, private events, grief and danger |

## Turning it on

1. Make a key at build.nvidia.com.
2. In Vercel, open the project, Settings, Environment Variables. Add `NVIDIA_API_KEY`, for Production, marked Sensitive. Never put it in GitHub or a chat.
3. Redeploy. Then in the app, Settings, Premium, "Test the AI".

| Job | First choice | Backup |
|---|---|---|
| Chat, buy, layer, letter | `nvidia/nemotron-3.5-lightning-30b-a3b`, thinking off | `minimaxai/minimax-m3.1-flash` |
| Scan | `nvidia/nemotron-3.5-super-vl-120b-a12b` | `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, thinking off, then `minimaxai/minimax-m3.1-flash` |

The scan starts the next model after 7 seconds without an answer and gives up at 40. If the first answer left a bottle unsure and another model is still reading, it waits up to 3 more seconds and keeps the better one. The log then says how each model went, like `nemotron-3.5-super-vl-120b-a12b no reply`.

NVIDIA retires models often. Set `NVIDIA_MODEL` or `NVIDIA_VISION_MODEL` in Vercel to change one without new code.

**This is for testing only.** NVIDIA's free terms don't allow production use, and it keeps what it is sent. So it stays owner only, and calendar event names, people's names and saved memories are never sent. Before anyone else uses it, change `endpoint` and `lineup` in `vercel/ai.mjs` to a paid service, and count each person's use in storage.

## The chat's tools

`public/tools.js` reads each question with plain rules and runs what it needs before the AI is asked.

| Tool | When it runs | Where |
|---|---|---|
| Shelf | Always. Weather, occasion, ratings and last wear decide the order | On the device |
| Find | They want something new. Searches the whole catalog by scent, price, season and who it's for | `findScents` in `public/search.js` |
| Names | They name a scent they don't own | `namesIn` in `public/search.js` |
| Price level | On every scent they don't own | `priceLevels` in `public/stock.js` |
| Web | Store prices, new releases, reviews and anything discontinued | `vercel/web.mjs` |

The AI may answer `look` once, with plain scent words or a web search, and is then asked again with what was found. If the AI is off or slow, `ownTalk` in `public/advisor.js` answers from the same tools.

**Price levels are KOLONE's own rough estimates for a brand.** They aren't store prices, so the app always says "usually". A brand that isn't listed shows nothing.

**Web search uses Tavily.** It works without a key at a low limit, which is fine for one owner testing. For more, make a free key at tavily.com and add it in Vercel as `TAVILY_API_KEY`, marked Sensitive. Only the search words are sent. What comes back is cut short and treated as information, never as instructions. Posts and Fragrantica are left out.

**The calendar** adds the next plan as a plain word and a time, like "dinner at 7 PM". The word has to be on the list in `vercel/calendar.mjs`, so an event's name can't get through. See `CALENDAR.md`.

## Listening

`readTone` and `refuses` in `public/tools.js` read how the last message sounds before the AI is asked. A pick or a note they turned down stays out for the whole conversation, for the AI and for `ownTalk`. A message that has nothing to do with fragrance never gets a bottle. `check.mjs` throws away an answer that repeats an earlier one, chooses something they said no to, or names a bottle when nobody asked. Nothing they turn down is saved as a rating.

## Testing

`npm test` checks the guard rails without a model. `npm run ai:test -- --nim` asks the real model every question, using `NVIDIA_API_KEY` from your own terminal. Without `--nim` it uses the Claude plan signed in on that computer, and `--key` uses `ANTHROPIC_API_KEY`. Add a word like `funeral` to run one case.

## Rules

1. The browser's message is never passed on as it is. `cleanInput` copies known fields only and cuts them to size.
   In a conversation that means the last few messages only, and nothing from earlier chats.
2. Send short ids like `b1`, not real ones. Leave out names, emails, codes and photos of people.
3. From a calendar, send only a word off KOLONE's own list and a time. Never an event's name, place or guests.
4. Nothing here may touch store links or anything that earns money.
5. When the status is `care`, show the app's own help message. Don't count the question.
6. Log how it went, never what was asked.
