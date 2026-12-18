# Redial

**Rehearse your next phone call before you make it.**

Built at the Grok Build Hackathon Vienna 2026.

## The problem

In a new language, phone calls are the hardest part. You have no gestures, no lip-reading, and no time to look anything up. Vienna runs on phone calls: the Hausverwaltung about the heating, the Magistrat about a Meldezettel, the landlord about a viewing.

## What it does

Open Redial, pick the language you speak and the language of the call (the first menu opens on English, the second menu opens on German), then choose the call: Hausverwaltung, Magistrat, Würstelstand, or your own.

1. **Plays the other side.** Grok Voice is the clerk, the landlord, or the stand, one question at a time.
2. **Corrects you in the moment.** The right line is in the call language. The short explanation is in the language you speak.
3. **Looks up the office call.** For an admin call it checks official Vienna sources, and keeps going if that takes longer than 12 seconds.
4. **Writes the cheat sheet.** Phrases for the real call, what to have ready, corrections, Austrian words, and flashcards.
5. **Shows the room.** `/live` is the projector. `/s/:id` is the page on your phone.

If the microphone is blocked, type a line. Without `XAI_API_KEY`, voice stays off, and **Preview a sample sheet** still fills the projector and the phone page.

## Run it

```bash
npm install
cp .env.example .env
npm run dev
```

The dev server listens on port 3847.

## Languages

- **I speak** is the coach: greetings, explanations, and the cheat sheet translations.
- **The call is in** is the language you practice out loud.

German on the call uses Austrian usage: Sie at an office, du at a Würstelstand.

## What the voice session calls

The browser holds a short-lived voice token. Tool calls land here with header `X-Session-Token`:

- `POST /api/research_call` for an office call. Cached topics return at once. Otherwise Olostep, then Apify, then `{ "ok": false }` after 12 seconds.
- `POST /api/save_scene` stores mistakes, new words, and one key sentence.
- `POST /api/finish_session` writes the cheat sheet and returns `report_path`.
- `GET /api/learner?caller_id=` returns the name, weak spots, and languages for a return visit.
- `GET /live` polls `GET /api/live` every 2 seconds.

## Deploy

On any host that runs Node and Postgres:

1. Set `DATABASE_URL`, `XAI_API_KEY`, `OLOSTEP_API_KEY`, and `APIFY_TOKEN`.
2. Build with `npm run build` (it also applies `migrations/`) and start with `npm start`. The server reads `PORT`.

Locally, without `DATABASE_URL`, sessions, learners, and cached research stay in `.pglite/`.

## Original brief

`agent/` and `backend/SPEC.md` are the first brief, written for a Mazed phone agent. This app talks to Grok Voice from the browser instead, so the rehearsal can be in more than English.
