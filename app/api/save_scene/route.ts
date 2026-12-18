import { crossSite, json, readBody, sessionToken } from "@/lib/http"
import { saveScene, withSession } from "@/lib/session"
import { clip } from "@/lib/text"

export async function POST(request: Request) {
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readBody(request)
  if (!body) return json({ ok: false, error: "invalid json" }, 400)
  const found = await withSession(clip(body.session_id, 40), sessionToken(request))
  if ("error" in found) return json({ ok: false, error: found.error }, found.status)
  const session = await saveScene(found.session, body)
  return json({ ok: true, session_id: session.id, scene_index: session.scenes.length })
}
