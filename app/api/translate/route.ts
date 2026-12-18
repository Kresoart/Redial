import { connection } from "next/server"
import { grokJSON, hasXaiKey } from "@/lib/grok"
import { allow, crossSite, json, readBody, sessionToken } from "@/lib/http"
import { language } from "@/lib/languages"
import { withSession } from "@/lib/session"
import { clip } from "@/lib/text"

export async function POST(request: Request) {
  await connection()
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readBody(request)
  if (!body) return json({ ok: false, error: "invalid json" }, 400)
  const found = await withSession(clip(body.session_id, 40), sessionToken(request))
  if ("error" in found) return json({ ok: false, error: found.error }, found.status)
  const text = clip(body.text, 500)
  if (!text) return json({ ok: true, gloss: "" })
  if (found.session.coach_lang === found.session.call_lang) return json({ ok: true, gloss: "" })
  if (!hasXaiKey()) return json({ ok: true, gloss: "" })
  if (!allow(`gloss:${found.session.id}`, 40, 10 * 60 * 1000) || !allow("gloss:global", 200, 60 * 60 * 1000)) {
    return json({ ok: true, gloss: "" })
  }
  const coach = language(found.session.coach_lang, "en")
  const payload = await grokJSON({
    timeoutMs: 8000,
    maxTokens: 80,
    system: `Translate the phone line into ${coach.name}. Return JSON {"gloss":""}. One short spoken sentence. No advice, no quotes, no labels.`,
    user: text,
  })
  return json({ ok: true, gloss: clip(payload?.gloss, 240) })
}
