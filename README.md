# Slack Standup for Even Realities G2

**Your one Slack mention, on your G2, answered with one tap before you sit down at standup.**

![Slack Standup: the mention on the glasses and the reply in Slack](docs/gallery/00-hero.jpg)

**What Even AI can't do:** Even AI can answer a question you ask. It cannot read your private Slack workspace or post into #standup for you. Slack Standup does both from the G2 touchpad, without taking out your phone.

## The moment (Usefulness on G2, 30%)

8:58. Two minutes to standup, coffee in one hand, phone in the bag. Priya, the PM, posts in #daily-standup: "@Kamal is the payments retry fix ready to ship today? Need a yes or no before standup."

1. **NEEDS YOU.** The lens shows only the newest message that @-mentions you and that you have not answered: who, which channel, how long ago.
![mention](docs/gallery/01-mention.jpg)
2. **REPLY 1/3.** Tap. Three short drafts. Swipe to cycle, tap to send.
![draft](docs/gallery/02-draft.jpg)
3. **SENT, 5s UNDO.** The reply lands in Priya's thread as you. A countdown shows on the lens; double tap within 5 seconds deletes it from Slack.
![sent](docs/gallery/03-sent-undo.jpg)
4. **RUNNING LATE.** From the mention or idle screen: swipe, tap. "Running 5 min late to standup, start without me." is posted to #daily-standup.
![late](docs/gallery/04-late.jpg)
5. **The result in Slack**, seconds later, in a real workspace:
![slack thread](docs/gallery/05-slack-thread.jpg)

## Read and write (25%)

| | What | Slack Web API |
|---|---|---|
| Read | channels you are in | users.conversations |
| Read | newest unanswered @-mention of you (skips threads you already replied in) | conversations.history |
| Read | sender name | users.info |
| Write | threaded reply, posted as you | chat.postMessage (thread_ts, user token) |
| Write | "5 min late" preset to #daily-standup | chat.postMessage |
| Write | undo within 5s | chat.delete |

Acting is one tap: no dictation, smart defaults. Drafts come from an LLM (OpenRouter) when a key is set, otherwise from deterministic templates matched to the question, so the lens always has three options.

## Connect your account in 3 steps

![connect](docs/gallery/06-connect.jpg)

1. The lens shows a 4 digit pairing code.
2. On your phone, the connect page shows the same code and an **Add to Slack** button.
3. Slack's own OAuth consent screen: **Allow**. The lens switches to your mentions. The OAuth state must equal the code on the lens, so only the person wearing the glasses can pair them.

## How it works (Technical execution, 20%)

G2 Even Hub app (TypeScript, 576x288 text lens) polls a small Node proxy every 3s. The proxy holds the Slack tokens and calls the Slack Web API. Tokens never reach the glasses.

- app/src/state.ts: pure state machine (PAIR, IDLE, NEEDS YOU, REPLY, RUNNING LATE, SENT, UNDONE)
- app/src/view.ts: pure renderers, every screen fits 9 lines x 44 chars
- server/src/server.ts: Slack OAuth v2, pairing code, JSON API (/api/state, /api/reply, /api/late, /api/undo)
- 9 automated tests: gesture flows, the 5s undo window, every screen fits the lens, mention selection, LLM fallback

## UX for display and voice (15%)

One screen, one decision. The top line always says what state you are in, the bottom line always says what tap, swipe and double tap do. Text is wrapped to the measured lens width, no scrolling inside a screen.

## Safety

- Nothing is sent without a tap. Double tap backs out of any draft.
- 5 second undo after every send, done with a real chat.delete.
- Least-privilege scopes: read channels and history, write messages, nothing admin.
- Tokens stay on the server (file mode 600, gitignored). The glasses only see message text.
- Only messages addressed to you are shown.

## Business (10%)

Per-seat add-on for Slack teams that issue G2 to managers and on-call engineers: the people who walk between meetings and get pinged most. Same pattern extends to Microsoft Teams and Google Chat.

## What is real, and what is next

- Real: the Slack workspace, the OAuth install, the mention, the threaded reply posted as the user, the #daily-standup post and the undo delete. Every image above is a real Even Hub simulator frame or a real Slack screenshot.
- Demo teammates (Priya, Arjun, Mei) are posted by the app's bot with a display name, since the demo workspace has one human.
- Drafts in the demo are templates (no LLM credits at recording time); the LLM path is coded and tested for fallback.
- Next: run on physical G2, Slack Events API push instead of polling, voice replies, pick your standup channel.

## Run it

Requires Node 24 (TypeScript runs natively, no build step for the server).

1. Create the Slack app from `slack-app-manifest.json` (api.slack.com > Create an App > From a manifest), with redirect URL `http://localhost:8790/slack/oauth/callback`.
2. Put its credentials in `.secrets/app.json`: `{"client_id":"...","client_secret":"..."}`.
3. Start everything:

```bash
cd server && npm start                     # http://localhost:8790, prints the pairing code
cd app && npm install
VITE_API_URL=http://localhost:8790 npx vite --port 5174
npx evenhub-simulator --automation-port 9899 http://localhost:5174
```

4. Open `http://localhost:8790`, press **Add to Slack**, Allow.
5. Optional demo data: `cd server && node src/seed.ts daily-standup "<@YOUR_USER_ID> is the fix ready to ship?" "Priya (PM)"`.

Optional: `OPENROUTER_API_KEY` turns on LLM drafts (gpt-4o-mini via OpenRouter, 6s timeout). Without it, or on any LLM error, drafts come from deterministic templates so the lens always has three options. The demo film uses the template drafts.

## Tests

```bash
cd app && npm test        # reducer flows, undo window, every screen fits the lens; plus tsc
cd server && npm test     # drafts, LLM fallback, mention selection
```

9 tests, all passing.

## Links

- DoraHacks Build: https://dorahacks.io/build/52615
- Demo video: https://www.youtube.com/watch?v=o9wR9Rc7Wd8 (mirror: https://files.catbox.moe/lap3f4.mp4)
- Built for the Even Realities Heads Up hackathon, Track 01 Messaging & News

## License

MIT
