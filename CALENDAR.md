# Calendar

KOLONE can read today's plans to choose a bottle. Owner only for now, because it is part of Premium.

| Way in | Cost | Setup |
|---|---|---|
| Private calendar link | Free | None. Paste it in Settings, Calendar |
| Google sign-in | Free | The steps below, once |

## What happens to someone's events

1. The server reads today's events and turns each name into a kind of plan, a word from a fixed list and a time.
2. Names, places and guests stop there. Medical, legal and money events are dropped completely.
3. The phone keeps today's short list. Ask KOLONE may be told "dinner at 7 PM" and nothing more.
4. The link or Google sign-in is locked with `KOLONE_SECRET` and kept in a cookie on their own phone. It isn't in the database, the page can't read it, and signing out clears it.
5. Logs say whether it worked, never what was in it.

Links only work from Google, iCloud and Outlook, so nobody can use the server to reach other addresses.

## Turning on Google sign-in

Google charges nothing for this. The Calendar API has a free Standard Tier and needs no billing account.

1. Go to console.cloud.google.com and make a project called KOLONE. Skip anything that asks for a card.
2. Search for "Google Calendar API" and press Enable.
3. Open "Google Auth Platform" and press Get started. Name the app KOLONE, add your email and choose External.
4. Under Data Access, add the scope `https://www.googleapis.com/auth/calendar.events.owned.readonly`. It can only read, and only calendars they own.
5. Under Clients, create a client. Choose Web application and add this redirect address exactly: `https://www.kolone.app/api/calendar/back`
6. In Vercel, open the project, Settings, Environment Variables. Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for Production, both marked Sensitive. Never put them in GitHub or a chat.
7. Under Audience, press Publish app. While it says Testing, Google signs everyone out every 7 days.
8. Redeploy. The button shows up in Settings, Calendar.

## Before launch

Until Google reviews the app, people see a warning page first and only 100 people can ever connect. The review is free and can take up to 10 days. It needs a privacy policy on kolone.app, the domain confirmed as yours, and a short video of the calendar in use.
