import { allow, crossSite, json, readBody, sessionToken } from "@/lib/http"
import { noteCaption, withSession } from "@/lib/session"
import { clip } from "@/lib/text"

export async function POST(request: Request) {
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readBody(request)
  if (!body) return json({ ok: false, error: "invalid json" }, 400)
  const found = await withSession(clip(body.session_id, 40), sessionToken(request))
  if ("error" in found) return json({ ok: false, error: found.error }, found.status)
  if (!allow(`caption:${found.session.id}`, 120, 60 * 1000)) return json({ ok: true, skipped: true })
  const role = body.role === "user" ? "user" : "assistant"
  await noteCaption(found.session, role, clip(body.text, 500), clip(body.gloss, 300))
  return json({ ok: true })
}
