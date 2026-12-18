# Redial

Rehearse a phone call before you make it. The first menu, the language you speak, opens on English. The second menu, the language of the call, opens on German. The other person on the line is Grok Voice.

A stage screen at `/watch` shows a room code and a QR code. Scan it, or open `/join` and type the four digits. During the call, Pause stops the microphone and the other side waits until you resume. When the call ends, a phone page at `/s/:id` holds the cheat sheet, corrections, and flashcards.

## Run it

```bash
npm install
cp .env.example .env
npm run dev
```

Open the rehearsal page, pick the languages, choose a female or male voice, and press Start the call. Add details about the call if you want. Research stays off unless you turn it on. Female uses Ursa. Male uses Castor.

Without `XAI_API_KEY`, voice and typed replies stay off. **Preview a sample sheet** still fills the projector and the phone page in the languages you picked.

## Languages

Two menus:

- **I speak** is the coach: greetings, explanations, the cheat sheet translations.
- **The call is in** is the language you practice out loud.

German on the call uses Austrian usage (Sie at an office, du at a Würstelstand). Any other language in the list works the same way.

## What the voice agent calls

The browser holds a short-lived voice token. Tool calls land here, with header `X-Session-Token`:

- `POST /api/research_call` `{ "session_id", "topic" }` only when the caller turned lookup on. Apify searches official Vienna pages while the call continues, and is given up to about 22 seconds. Olostep is used only if Apify returns nothing. Otherwise the call continues with `{ "ok": false }`.
- `POST /api/plan` stores four short beats: the opening, the ask, the details, then the close. The caller hears the other person first. The plan is not read aloud.
- `POST /api/choose_next` stores the next move after a beat: drill one line, run the beat again, go to the next beat, or stop only when every beat has been practiced and the latest run had no mistake.
- `POST /api/save_scene` stores mistakes, new words, and one key sentence.
- `POST /api/finish_session` writes the cheat sheet and returns `report_path`. The agent calls it only after the caller agrees to stop.
- `GET /api/learner?caller_id=` with header `X-Learner-Secret` returns name, weak spots, and the languages for a return visit.
- `GET /live` polls `GET /api/live` every 2 seconds.

## Deploy

On Railway (or any host that runs Node + Postgres):

1. Set `DATABASE_URL`, `XAI_API_KEY`, `OLOSTEP_API_KEY`, and `APIFY_TOKEN`.
2. Build with `npm run build` (which also applies SQL migrations in `migrations/`) and start with `npm start`. The server reads `PORT`.

Locally without `DATABASE_URL`, sessions, learners, and cached research persist in `.pglite/` via PGlite.
