# KOLONE's AI

Not connected to the app yet. This folder is what the server will use once there is an API key.

| File | What it does |
|---|---|
| `prompt.mjs` | What the AI is told, which model does each job, and the shape of each answer |
| `check.mjs` | Checks every answer. A bad one returns null and the app uses KOLONE's own rules |
| `cases.mjs` | Test questions, including tricks, private events, grief and danger |

`npm test` checks the guard rails without a model. `npm run ai:test` asks the real model every question, using the Claude plan signed in on that computer. Add `-- --key` to use `ANTHROPIC_API_KEY`, or `-- funeral` for one case.

## Rules for connecting it

1. The live app uses an API key from the Claude Console, stored in Vercel. Never a personal Claude plan.
2. The server builds the input. Send short ids like `b1`, not real ones. Leave out names, emails, codes and photos of people.
3. Calendar events arrive as a title and a start time, for today only. Never send guests, places, links or descriptions. Don't save or log them.
4. Calendar data never touches store links or anything that earns money.
5. When the status is `care`, show the app's own help message with real resources. Don't count the question.
6. When the checker returns null, or the model takes longer than 8 seconds, answer with KOLONE's own rules.
