import { allow, crossSite, json, readBody, sessionToken } from "@/lib/http"
import { finishSession, withSession } from "@/lib/session"
import { clip } from "@/lib/text"

export async function POST(request: Request) {
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readBody(request)
  if (!body) return json({ ok: false, error: "invalid json" }, 400)
  const found = await withSession(clip(body.session_id, 40), sessionToken(request))
  if ("error" in found) return json({ ok: false, error: found.error }, found.status)
  if (body.ended !== true && found.session.decision?.move !== "ready") {
    return json({ ok: false, keep_practicing: true })
  }
  if (!allow(`finish:${found.session.id}`, 4, 15 * 60 * 1000) || !allow("finish:global", 80, 60 * 60 * 1000)) {
    return json({ ok: false, error: "slow down" }, 429)
  }
  try {
    const done = await finishSession(found.session, body)
    return json({ ok: true, session_id: done.session.id, report_url: done.report_path, report_path: done.report_path })
  } catch {
    return json({ ok: false, error: "sheet failed" }, 500)
  }
}
