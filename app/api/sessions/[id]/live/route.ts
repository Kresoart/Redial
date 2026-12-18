import { crossSite, json, sessionToken } from "@/lib/http"
import { markLive, withSession } from "@/lib/session"

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = crossSite(request)
  if (blocked) return blocked
  const { id } = await context.params
  const found = await withSession(id, sessionToken(request))
  if ("error" in found) return json({ ok: false, error: found.error }, found.status)
  const session = await markLive(found.session)
  return json({ ok: true, session_id: session.id, status: session.status })
}
