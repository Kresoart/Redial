# Test checklist (first 30 minutes)

Run these on a bare agent before building anything else. Decide the scope once they're done.

| # | Test | How | If it fails |
| --- | --- | --- | --- |
| 1 | Do grammar mistakes survive transcription? | Say "Ich habe gegangen" and check the transcript. | Transcription is fixing errors. Focus on mistakes it can't fix: du vs Sie, wrong or missing words, Tomate vs Paradeiser. |
| 2 | Does it catch du vs Sie? | Say "Kannst du meine Heizung reparieren?" to the Hausverwaltung. | Tighten the instructions; this is the most reliable demo correction. |
| 3 | Does it teach Austrian words? | Say "Ich brauche ein Tomate". It should fix the article and teach "Paradeiser". | Add a vocabulary list to the knowledge base. |
| 4 | Can it call an API mid-call? | Point `save_scene` at a webhook.site URL and finish a scene. | Ask the Mazed team for a webhook that sends the transcript after the call, and generate the report from that. |
| 5 | Voice quality and lag | Have a full short scene. | Try another German voice or a faster model. |
| 6 | Two agents with different voices | Route coach → character → coach on the canvas. | After 20 minutes without success, use one agent that switches roles. |
| 7 | Video / vision | Join by video and hold up a menu or letter. | Drop the vision stretch goal. |
| 8 | Outbound calls | Ask the agent to call you. | Drop the "your phone rings mid-pitch" moment. |
| 9 | Grok as the model | Ask the Mazed team. Grok's API is OpenAI-compatible, so a custom endpoint may work. | Use Grok in the backend only. |

Questions for the Mazed team: 4, 6, 7, 8 and 9.
