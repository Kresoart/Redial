import { connection } from "next/server"
import { allow, clientIp, json } from "@/lib/http"
import { language } from "@/lib/languages"
import { findLearner, tokensMatch } from "@/lib/store"
import { clip } from "@/lib/text"

export async function GET(request: Request) {
  await connection()
  if (!allow(`learner:${clientIp(request)}`, 30, 10 * 60 * 1000)) return json({ ok: false, error: "slow down" }, 429)
  const url = new URL(request.url)
  const callerId = clip(url.searchParams.get("caller_id"), 80).replace(/[^\w.+@:-]/g, "")
  const secret = clip(request.headers.get("x-learner-secret"), 80)
  if (!callerId) return json({ ok: false, error: "caller_id is required" }, 400)
  const learner = /^[\w-]{16,80}$/.test(secret) ? await findLearner(callerId) : null
  if (!learner || !learner.secret || !tokensMatch(secret, learner.secret)) {
    return json({
      ok: true,
      caller_id: callerId,
      name: "",
      level: "",
      weak_spots: [],
      upcoming_call: "",
      coach_lang: "en",
      call_lang: "de",
      seen_before: false,
    })
  }
  return json({
    ok: true,
    caller_id: learner.caller_id,
    name: learner.name,
    level: learner.level,
    weak_spots: learner.weak_spots,
    upcoming_call: learner.upcoming_call,
    coach_lang: language(learner.coach_lang, "en").id,
    call_lang: language(learner.call_lang, "en").id,
    seen_before: true,
  })
}
