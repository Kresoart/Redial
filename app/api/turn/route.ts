import { allow, crossSite, json, readBody, sessionToken } from "@/lib/http"
import { typedTurn } from "@/lib/coach"
import { withSession } from "@/lib/session"
import { clip } from "@/lib/text"

export async function POST(request: Request) {
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readBody(request)
  if (!body) return json({ ok: false, error: "invalid json" }, 400)
  const found = await withSession(clip(body.session_id, 40), sessionToken(request))
  if ("error" in found) return json({ ok: false, error: found.error }, found.status)
  if (!allow(`turn:${found.session.id}`, 30, 15 * 60 * 1000) || !allow("turn:global", 120, 60 * 60 * 1000)) {
    return json({ ok: false, error: "slow down" }, 429)
  }
  try {
    return json(await typedTurn(found.session, clip(body.text, 500)))
  } catch {
    return json({ ok: false, error: "turn failed" }, 500)
  }
}
