# API actions the agent calls

Set these up as API actions in Mazed. Point them at your deployed backend. Until it exists, use a test URL from webhook.site to check that Mazed sends what you expect.

If Mazed lets you add headers, send `X-Tool-Secret: <MAZED_TOOL_SECRET>` so only your agent can write to the backend.

## `save_scene`

Called at the end of every scene, during the debrief.

`POST /api/save_scene`

```json
{
  "caller_id": "+43...",
  "caller_name": "Anna",
  "level": "beginner",
  "scenario": "Hausverwaltung: broken heating",
  "mistakes": [
    { "said": "Kannst du meine Heizung reparieren?", "correct": "Können Sie meine Heizung reparieren?", "note": "Use Sie with the Hausverwaltung" }
  ],
  "new_words": [
    { "word": "Paradeiser", "meaning": "tomato (Austrian)" }
  ],
  "key_sentence": "Können Sie bitte morgen jemanden vorbeischicken?"
}
```

Returns `{ "ok": true, "session_id": "..." }`.

## `finish_session`

Called once, when the caller wants to stop.

`POST /api/finish_session`

```json
{ "caller_id": "+43...", "upcoming_call": "Hausverwaltung tomorrow at 10" }
```

Returns `{ "ok": true, "report_url": "https://.../s/<session_id>" }`. The backend asks Grok for the cheat sheet and flashcards at this point.

## Optional: `get_learner`

Only needed if Mazed's built-in memory isn't enough.

`GET /api/learner?caller_id=+43...`

Returns `{ "name": "Anna", "level": "beginner", "weak_spots": ["du vs Sie"], "last_scenario": "...", "upcoming_call": "..." }`.
