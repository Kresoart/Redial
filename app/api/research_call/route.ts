import { allow, crossSite, json, readBody, sessionToken } from "@/lib/http"
import { runResearch, withSession } from "@/lib/session"
import { clip } from "@/lib/text"

export async function POST(request: Request) {
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readBody(request)
  if (!body) return json({ ok: false, error: "invalid json" }, 400)
  const found = await withSession(clip(body.session_id, 40), sessionToken(request))
  if ("error" in found) return json({ ok: false, error: found.error }, found.status)
  if (!found.session.lookup) return json({ ok: false })
  if (!allow(`research:${found.session.id}`, 4, 15 * 60 * 1000) || !allow("research:global", 60, 60 * 60 * 1000)) {
    return json({ ok: false })
  }
  try {
    const result = await runResearch(found.session, clip(body.topic, 240) || found.session.topic)
    return json(result)
  } catch {
    return json({ ok: false })
  }
}
