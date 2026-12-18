# Generalprobe

**Rehearse your next German phone call before you make it.**

A voice and video call agent built on [Mazed](https://mazed.ai) at the Grok Build Hackathon Vienna 2026.

## The problem

In a new language, phone calls are the hardest part. You have no gestures, no lip-reading and no time to look anything up. And Vienna runs on phone calls: the Hausverwaltung about your heating, the Magistrat about your Meldezettel, the landlord about a flat viewing.

## What it does

Call the number, say which call you're dreading, and Generalprobe:

1. **Warms you up.** Beginners learn 3 key phrases before the scene starts.
2. **Plays the other side.** A character (the Hausverwaltung, a Würstelstand, the Magistrat) talks to you in German at your level. When you make a mistake, it repeats your sentence back correctly without breaking the scene.
3. **Debriefs you.** The coach names your two biggest fixes and has you say the key sentence again, correctly.
4. **Sends you a cheat sheet** with phrases for the real call, your corrections, Austrian words (Paradeiser, Erdäpfel, Sackerl) and flashcards.
5. **Remembers you.** Next time it asks how the real call went and picks up where you left off.

## How it works

```
Caller ── phone / video ──▶ Mazed agent (coach ↔ character)
                               │
                               │  save_scene / finish_session  (Mazed API actions)
                               ▼
                            Backend ──────▶ Grok API (cheat sheet + flashcards)
                               │
                               ▼
                    Live page (big screen) + report page (per caller)
```

## Mazed features used

Tick these off as they go live. The Mazed judges will look for them.

- [ ] Telephony: the agent answers a real phone number
- [ ] Agent Canvas conversation flow (warm-up → scene → debrief)
- [ ] Multi-agent routing: coach ↔ character, with different voices
- [ ] Knowledge base: phrase banks per scene and Austrian vocabulary
- [ ] Persistent memory across calls (name, level, weak spots, upcoming call)
- [ ] Language detection: German with English help for beginners
- [ ] API actions mid-call (`save_scene`, `finish_session`)
- [ ] Video / vision (stretch): hold up a letter, and the tutor explains it and builds the rehearsal from it

## Built with Grok

- **Grok Build:** _describe how you used it, for example to build the backend and the live/report pages_
- **Grok API:** generates each caller's cheat sheet and flashcards from the mistakes logged during the call
- **Grok in Mazed:** _fill in if Grok runs as the agent's model_

## Repo layout

| Path | What's in it |
| --- | --- |
| `agent/instructions.md` | The agent's instructions to paste into the Mazed Agent Canvas |
| `agent/tools.md` | The API actions the agent calls, with their JSON |
| `agent/test-checklist.md` | What to test first, and what to do if a test fails |
| `backend/SPEC.md` | Spec for the backend, plus a prompt to hand to Grok Build |

## Responsible AI

- The agent says it's an AI at the start of every call (EU AI Act transparency rule).
- It never infers emotions from voice or video, and never gives grades or scores. It's a practice tool, not an assessment.
- Mistakes and flashcards are stored per caller only for the session and the follow-up call.

## Team

- _Name, role_
