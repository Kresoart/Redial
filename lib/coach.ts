import { grokJSON, hasXaiKey } from "./grok"
import { allow } from "./http"
import { findSession } from "./store"
import { clip } from "./text"
import { addTurn, chooseNext, finishSession, runResearch, savePlan, saveScene, voiceInstructions } from "./session"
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
  if (
    current.lookup
    && !current.research
    && current.scenario !== "wuerstelstand"
    && allow(`research:${current.id}`, 4, 15 * 60 * 1000)
    && allow("research:global", 60, 60 * 60 * 1000)
  ) {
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
Return JSON: {"reply":"","plan":null,"scene":null,"decision":null,"finished":false}.
reply is what you say now. The first reply greets them in the coach language, then starts the call language. After that, stay almost all in the call language. Use the coach language again only for a short correction or when they ask for help.
plan is null, or {focus, beats:[{title,goal}]} once, when the call is known and no plan exists yet. Four beats: opening, ask, details, close.
scene is null, or {title, key_sentence, mistakes:[{said,correct,note}], new_words:[{word,meaning}]} when a beat just finished.
decision is null, or {move, beat, line, reason} when a beat just finished. move is drill_line, retry_beat, next_beat, or ready. ready only after every beat was practiced and the latest run had no blocking mistake.
finished is true only after decision.move is ready and the caller agrees to stop. Do not set finished after the first beat.
Research notes: ${researchNote || "none"}`,
    user: history,
  })
  const reply = clip(payload?.reply, 600) || "…"
  await addTurn(fresh, "assistant", reply)
  const plan = payload?.plan
  if (plan && typeof plan === "object" && !fresh.plan) {
    await savePlan(fresh, plan as Record<string, unknown>)
  }
  const scene = payload?.scene
  if (scene && typeof scene === "object") {
    await saveScene(fresh, scene as Record<string, unknown>)
  }
  const decision = payload?.decision
  if (decision && typeof decision === "object") {
    await chooseNext(fresh, decision as Record<string, unknown>)
  }
  let reportPath = ""
  const latest = (await findSession(fresh.id)) ?? fresh
  if (payload?.finished === true && latest.decision?.move === "ready") {
    const done = await finishSession(latest, {})
    reportPath = done.report_path
  }
  return { ok: true, reply, finished: Boolean(reportPath), report_path: reportPath }
}
