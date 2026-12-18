# Backend spec

A small web service that receives the agent's API actions, asks Grok for a cheat sheet, and serves two pages. Keep it to one service with simple storage (a JSON file or SQLite is enough for the demo).

Deploy it to a real URL (Vercel, Railway or similar) as soon as the first endpoint works. Don't run the demo from a laptop that can go to sleep.

## Endpoints

| Method | Path | What it does |
| --- | --- | --- |
| `POST` | `/api/save_scene` | Stores one scene's mistakes, new words and key sentence for the caller. Body in `agent/tools.md`. |
| `POST` | `/api/finish_session` | Marks the session finished, calls Grok to build the cheat sheet and flashcards, stores them, returns `report_url`. |
| `GET` | `/api/learner?caller_id=` | Optional. Returns name, level, weak spots and upcoming call for the memory greeting. |
| `GET` | `/api/sessions/latest` | Returns the most recent session with all its scenes. Used by the live page. |
| `GET` | `/live` | Big-screen page for the demo. Polls `/api/sessions/latest` every 2 seconds. Shows the caller's name and scenario, and each correction appearing as a card ("said" struck through, "correct" in bold). When the session finishes, shows a QR code to the report. |
| `GET` | `/s/:id` | The caller's report: cheat sheet for the real call, corrections, Austrian words and flip-card flashcards. Mobile-friendly. |

If `X-Tool-Secret` is configured, reject `POST` requests without the matching header.

## Grok call (in `finish_session`)

Use the Grok API (`XAI_API_KEY`, OpenAI-compatible). Ask for JSON back:

```
You are a German teacher in Vienna. From the scenes below, build a study sheet for a learner who is about to make this real phone call: {upcoming_call or scenario}.

Return JSON only:
{
  "cheat_sheet": [ { "situation": "...", "say": "..." } ],   // 6-8 phrases for the real call, in German, Sie-form
  "corrections": [ { "said": "...", "correct": "...", "why": "..." } ],
  "austrian_words": [ { "word": "...", "meaning": "..." } ],
  "flashcards": [ { "front": "...", "back": "..." } ],        // 6-10 cards
  "next_step": "one sentence on what to practise next"
}

Level: {level}. Scenes: {scenes as JSON}
```

## Prompt to hand to Grok Build

> Build a small web app in this repo following `backend/SPEC.md` and `agent/tools.md`. Use [your stack, e.g. Next.js on Vercel / FastAPI]. Store data in [a JSON file / SQLite]. Read `XAI_API_KEY` and `MAZED_TOOL_SECRET` from the environment (see `.env.example`). Build the endpoints first and test them with curl, then the `/live` page, then the `/s/:id` report page. Keep the pages simple, clean and readable on a projector and on a phone.
