# Redial

Redial is a voice rehearsal for a real phone call. You pick the language you speak and the language of the call, then talk out loud. Grok Voice plays the other person: a landlord, a city clerk, someone at a Würstelstand, or whoever the call is with. It answers what you actually say, stays with the call when you go off the planned points, and keeps practicing until you can make that call on your own.

The call language opens on German, with Austrian usage. The language you speak opens on English. Coaching stays in the call language unless you are stuck or a correction needs a short explanation in your own language.

## What a rehearsal does

1. You start the call on the phone page. You can name the call, or leave it blank and say what it is about.
2. It greets you first in the language you speak. Then the other person starts, in the call language. The practice covers four parts: the opening, the ask, the details they ask back, and the close. Each part can run for several turns.
3. If you make a mistake, the call gives you the line to use. Pause stops the microphone so you can think. The bottom-right button turns the translation on and off. The transcript stays in a box you can scroll.
4. The rehearsal does not stop after the first try. It repeats or continues until every part has been practiced and the latest run had no mistake that would stop the real call.
5. When you hang up, a page at `/s/:id` holds the cheat sheet, corrections, and flashcards.

A stage screen at `/watch` shows the live transcript for a room. Scan the QR code, or open `/join` and type the four-digit code.

Research is off unless you turn it on. When it is on, the call can look up official pages for documents, hours, and who to ask, and the conversation continues while that lookup runs.

## Run it

```bash
npm install
cp .env.example .env
npm run dev
```

Open the rehearsal page, pick the languages, choose a female or male voice, and press Start the call. Female uses Ursa. Male uses Castor.

`XAI_API_KEY` is required for the voice call and for typed replies. `APIFY_TOKEN` is used when research is on. `OLOSTEP_API_KEY` is the backup lookup if Apify returns nothing.

## Languages

Two menus:

- **I speak** is your own language, used for a short correction when the call language is not enough, and for the cheat sheet translations.
- **The call is in** is the language you practice out loud.

German on the call uses Austrian usage: Sie at an office, du at a Würstelstand. Any other language in the list works the same way.

## What the voice agent calls

The browser holds a short-lived voice token. Tool calls land here, with header `X-Session-Token`:

- `POST /api/research_call` `{ "session_id", "topic" }` only when the caller turned lookup on. Apify searches official Vienna pages while the call continues, and is given up to about 22 seconds. Olostep is used only if Apify returns nothing. Otherwise the call continues with `{ "ok": false }`.
- `POST /api/plan` stores four short beats: the opening, the ask, the details, then the close. The caller hears the other person first. The plan is not read aloud.
- `POST /api/choose_next` stores the next move after a beat: drill one line, run the beat again, go to the next beat, or stop only when every beat has been practiced and the latest run had no mistake.
- `POST /api/save_scene` stores mistakes, new words, and one key sentence.
- `POST /api/finish_session` writes the cheat sheet and returns `report_path`. The agent calls it only after the caller is ready and agrees to stop. Hanging up ends the call.
- `GET /api/learner?caller_id=` with header `X-Learner-Secret` returns name, weak spots, and the languages for a return visit.
- `GET /live` polls `GET /api/live` every 2 seconds.

## Deploy

On Railway (or any host that runs Node + Postgres):

1. Set `DATABASE_URL`, `XAI_API_KEY`, `OLOSTEP_API_KEY`, and `APIFY_TOKEN`.
2. Build with `npm run build` (which also applies SQL migrations in `migrations/`) and start with `npm start`. The server reads `PORT`.

Locally without `DATABASE_URL`, sessions, learners, and cached research persist in `.pglite/` via PGlite.
