import { allow, clientIp, crossSite, json, readBody } from "@/lib/http"
import { openSession, readCaller } from "@/lib/session"

export async function POST(request: Request) {
  const blocked = crossSite(request)
  if (blocked) return blocked
  const body = await readBody(request)
  if (!body) return json({ ok: false, error: "invalid json" }, 400)
  if (!allow(`sample:${clientIp(request)}`, 20, 10 * 60 * 1000)) return json({ ok: false, error: "slow down" }, 429)
  const session = await openSession(readCaller(body), true)
  if (!session) return json({ ok: false, error: "unknown caller" }, 403)
  return json({
    ok: true,
    sample: true,
    session_id: session.id,
    report_path: `/s/${session.id}`,
  })
}
