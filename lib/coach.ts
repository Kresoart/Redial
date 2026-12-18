import { grokJSON, hasXaiKey } from "./grok"
import { findSession } from "./store"
import { clip } from "./text"
import { addTurn, finishSession, runResearch, saveScene, voiceInstructions } from "./session"
import type { Session } from "./types"

export async function typedTurn(
  session: Session,
  text: string,
): Promise<{ ok: true; reply: string; finished: boolean; report_path: string } | { ok: false; error: string }> {
  const line = clip(text, 500)
  if (!line) return { ok: false, error: "empty" }
  if (!hasXaiKey()) return { ok: false, error: "voice_unconfigured" }
  await addTurn(session, "user", line)

  let researchNote = ""
  const current = (await findSession(session.id)) ?? session
  if (!current.research && current.scenario !== "wuerstelstand") {
    const looked = await runResearch(current, current.topic)
    if (looked.ok) {
      researchNote = JSON.stringify({
        facts: looked.facts,
        sources: looked.sources,
        what_to_have_ready: looked.what_to_have_ready,
      })
    }
  }

  const fresh = (await findSession(session.id)) ?? session
  const history = fresh.turns.map((turn) => `${turn.role}: ${turn.text}`).join("\n")
  const payload = await grokJSON({
    timeoutMs: 20_000,
    maxTokens: 700,
    system: `${voiceInstructions(fresh, [])}
You are answering a typed line, not a live voice socket.
Return JSON: {"reply":"","scene":null,"finished":false}.
reply is what you say now, coach language plus any call-language line.
scene is null, or {title, key_sentence, mistakes:[{said,correct,note}], new_words:[{word,meaning}]} when a scene just finished.
finished is true only when the caller wants to stop. After one attempt, review it and offer to try again. Do not set finished after the first scene.
Research notes: ${researchNote || "none"}`,
    user: history,
  })
  const reply = clip(payload?.reply, 600) || "…"
  await addTurn(fresh, "assistant", reply)
  const scene = payload?.scene
  if (scene && typeof scene === "object") {
    await saveScene(fresh, scene as Record<string, unknown>)
  }
  let reportPath = ""
  if (payload?.finished === true) {
    const done = await finishSession(fresh, {})
    reportPath = done.report_path
  }
  return { ok: true, reply, finished: Boolean(reportPath), report_path: reportPath }
}
