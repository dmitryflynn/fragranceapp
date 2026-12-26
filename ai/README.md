# KOLONE's AI

The server uses this folder through `vercel/ai.mjs`. Only the owner can reach it for now.

| File | What it does |
|---|---|
| `prompt.mjs` | What the AI is told, which model does each job, and the shape of each answer |
| `check.mjs` | Checks every answer. A bad one returns null and the app uses KOLONE's own rules |
| `cases.mjs` | Test questions, including tricks, private events, grief and danger |

## Turning it on

1. Make a key at build.nvidia.com.
2. In Vercel, open the project, Settings, Environment Variables. Add `NVIDIA_API_KEY`, for Production, marked Sensitive. Never put it in GitHub or a chat.
3. Redeploy. Then in the app, Settings, Premium, "Test the AI".

| Job | First choice | Backup |
|---|---|---|
| Chat, buy, layer, letter | `nvidia/nemotron-3.5-lightning-30b-a3b`, thinking off | `minimaxai/minimax-m3.1-flash` |
| Scan | `nvidia/nemotron-3.5-super-vl-120b-a12b` | `minimaxai/minimax-m3.1-flash` |

NVIDIA retires models often. Set `NVIDIA_MODEL` or `NVIDIA_VISION_MODEL` in Vercel to change one without new code.

**This is for testing only.** NVIDIA's free terms don't allow production use, and it keeps what it is sent. So it stays owner only, and calendar events, names and saved memories are never sent. Before anyone else uses it, change `endpoint` and `lineup` in `vercel/ai.mjs` to a paid service, and count each person's use in storage.

## Testing

`npm test` checks the guard rails without a model. `npm run ai:test -- --nim` asks the real model every question, using `NVIDIA_API_KEY` from your own terminal. Without `--nim` it uses the Claude plan signed in on that computer, and `--key` uses `ANTHROPIC_API_KEY`. Add a word like `funeral` to run one case.

## Rules

1. The browser's message is never passed on as it is. `cleanInput` copies known fields only and cuts them to size.
   In a conversation that means the last few messages only, and nothing from earlier chats.
2. Send short ids like `b1`, not real ones. Leave out names, emails, codes and photos of people.
3. If calendars are added, send a title and a start time for today only, on a paid service only. Don't save or log them.
4. Nothing here may touch store links or anything that earns money.
5. When the status is `care`, show the app's own help message. Don't count the question.
6. Log how it went, never what was asked.
