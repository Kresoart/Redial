import { connection } from "next/server"
import { hasXaiKey, mintVoiceToken } from "@/lib/grok"
import { allow, clientIp, crossSite, json, readBody } from "@/lib/http"
import { language } from "@/lib/languages"
import { openSession, readCaller, sessionUpdate } from "@/lib/session"
import { findLearner } from "@/lib/store"

export async function POST(request: Request) {
  await connection()
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readBody(request)
  if (!body) return json({ ok: false, error: "invalid json" }, 400)
  const ip = clientIp(request)
  if (!allow(`open:${ip}`, 20, 10 * 60 * 1000)) return json({ ok: false, error: "slow down" }, 429)

  const input = readCaller(body)
  const session = await openSession(input)
  if (!session) return json({ ok: false, error: "unknown caller" }, 403)
  const learner = await findLearner(session.caller_id)
  const weak = learner?.weak_spots ?? []

  let voice: { value: string; expires_at: number } | null = null
  let error = ""
  if (!hasXaiKey()) {
    error = "voice_unconfigured"
  } else if (!allow(`voice:${ip}`, 8, 10 * 60 * 1000) || !allow("voice:global", 40, 60 * 60 * 1000)) {
    return json({ ok: false, error: "slow down" }, 429)
  } else {
    voice = await mintVoiceToken()
    if (!voice) error = "voice_unavailable"
  }

  return json({
    ok: true,
    voice_ready: Boolean(voice),
    error,
    token: voice?.value ?? "",
    expires_at: voice?.expires_at ?? 0,
    session_id: session.id,
    session_token: session.token,
    ws_url: "wss://api.grok.com/v1/realtime?model=grok-voice-latest",
    session_update: sessionUpdate(session, weak),
    kickoff: session.topic
      ? session.lookup && session.scenario !== "wuerstelstand"
        ? `Say both of these out loud in this one reply, and do not stop after the first sentence. First, greet them in ${language(session.coach_lang, "en").name} in one short sentence. Second, say the other person's opening line in ${language(session.call_lang, "de").name}. Do not call make_plan in this reply. Then wait for the caller. Do not explain the plan. A lookup is already running. Do not call research_call and do not wait.`
        : `Say both of these out loud in this one reply, and do not stop after the first sentence. First, greet them in ${language(session.coach_lang, "en").name} in one short sentence. Second, say the other person's opening line in ${language(session.call_lang, "de").name}. Do not call make_plan in this reply. Then wait for the caller. Do not explain the plan. Do not call research_call.`
      : `Greet them first in ${language(session.coach_lang, "en").name}, in one short sentence. Then ask one short question in ${language(session.coach_lang, "en").name}: what call they want to practice. Do not invent the situation. As soon as they answer, speak as the other person in ${language(session.call_lang, "de").name}. Call make_plan then, and do not explain the plan.`,
  })
}
