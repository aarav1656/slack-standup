# Slack Standup for Even Realities G2

**Walking into standup, your glasses show the one Slack mention that needs you, with a reply ready. One tap sends it. One swipe tells the room you are 5 min late.**

Even AI can answer a question you ask; it cannot read your private Slack workspace or post into #standup for you. Slack Standup does both, from the G2 touchpad, without taking out your phone.

Demo film (78s): https://files.catbox.moe/lap3f4.mp4  ·  DoraHacks Build: https://dorahacks.io/build/52615

Built for the Even Realities **Heads Up** hackathon, Track 01: Messaging & News.

| Mention lands | Pick a reply | Sent, 5s undo |
|---|---|---|
| ![mention](docs/lens-mention.png) | ![draft](docs/lens-draft.png) | ![sent](docs/lens-sent.png) |
| **Running late preset** | **Undo deletes it from Slack** | **Real thread in Slack** |
| ![late](docs/lens-late.png) | ![undone](docs/lens-undone.png) | ![thread](docs/slack-thread.png) |

Every screen above is a real Even Hub simulator frame driven by a real Slack workspace (`Kamal Builds`). The reply in the thread was posted by the glasses tap.

## The moment

8:59, hallway, coffee in one hand. Priya posts in #daily-standup: "@Kamal is the payments retry fix ready to ship today? Need a yes or no before standup."

1. **NEEDS YOU**: the G2 shows who, where, how long ago, and the message. Only messages that @-mention you and that you have not answered.
2. **REPLY 1/3**: tap. Three drafts. Swipe cycles them.
3. **SENT**: tap. The reply goes into Priya's thread as you, through the Slack Web API. A 5 second countdown shows on the lens; double tap deletes it from Slack.
4. **RUNNING LATE**: from the mention or idle screen, swipe, tap. "Running 5 min late to standup, start without me." lands in #daily-standup. Same 5s undo.

## Gestures

| Screen | Tap | Swipe | Double tap |
|---|---|---|---|
| NEEDS YOU | open drafts | running-late preset | |
| REPLY n/3 | send this draft | next draft | back |
| RUNNING LATE | post to #daily-standup | | back |
| SENT | | | undo (within 5s) |

## Connect your Slack account, step by step

1. Start the server and the glasses app (below). The lens shows **PAIR** with a 4 digit code.
   ![pair](docs/lens-pair.png)
2. On your phone or laptop open the connect page (`http://localhost:8790`). It shows the same code and an **Add to Slack** button.
   ![connect page](docs/connect-page.png)
3. Slack's own consent screen asks you to allow Slack Standup in your workspace. Press **Allow**.
   ![consent](docs/connect-consent.png)
4. The page says **Connected** and the lens switches to your mentions. The OAuth `state` must equal the pairing code on the lens, so only the person looking at the glasses can pair them.
   ![done](docs/connect-done.png)

Tokens (a user token so replies post as you, plus a bot token) are written only to `.secrets/tokens.json` on your server, mode 600, gitignored. The glasses never see a token.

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

## Architecture

```
G2 glasses (Even Hub app, app/)            Slack Standup server (server/)             Slack
 576x288 text lens, touchpad    --poll-->   GET  /api/state  -> users.conversations ->  Web API
 state.ts pure reducer           3s         POST /api/reply  -> chat.postMessage (as you, in thread)
 view.ts pure renderers                     POST /api/late   -> chat.postMessage #daily-standup
 main.ts SDK glue + effects                 POST /api/undo   -> chat.delete
                                            GET  /slack/install, /slack/oauth/callback (OAuth v2)
```

| Part | File |
|---|---|
| Lens state machine | `app/src/state.ts` |
| Lens renderers, 9 lines x 44 chars | `app/src/view.ts` |
| Even Hub SDK glue | `app/src/main.ts` |
| Slack OAuth, pairing, JSON API | `server/src/server.ts` |
| Mention finder (newest unanswered @-mention) | `server/src/slack.ts` |
| Reply drafts (LLM with template fallback) | `server/src/drafts.ts` |
| Demo seeding | `server/src/seed.ts` |

## Tests

```bash
cd app && npm test        # reducer flows, undo window, every screen fits the lens; plus tsc
cd server && npm test     # drafts, LLM fallback, mention selection
```

9 tests, all passing.

## What is real and what is not yet

- Real: the Slack workspace, OAuth install, the mention, the threaded reply posted as the user, the #daily-standup post, the undo delete. All shown in the film from the Even Hub simulator.
- Demo personas (Priya, Arjun, Mei) are posted by the app's bot with a custom display name, because the demo workspace has one human.
- Drafts in the film are templates. The LLM path is wired and tested for fallback.
- Not yet: running on physical G2 hardware, Slack Events API push instead of 3s polling, per-user choice of the standup channel.

## License

MIT
