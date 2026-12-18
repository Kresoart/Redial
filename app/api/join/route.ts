import { connection } from "next/server"
import { allow, clientIp, crossSite, json, readBody } from "@/lib/http"
import { roomCodeOk } from "@/lib/room"
import { roomForCode } from "@/lib/store"
import { clip } from "@/lib/text"

export async function POST(request: Request) {
  await connection()
  const blocked = crossSite(request)
  if (blocked) return blocked
  const ip = clientIp(request)
  if (!allow(`join:${ip}`, 8, 15 * 60 * 1000) || !allow("join:global", 80, 60 * 60 * 1000)) {
    return json({ ok: false, error: "slow down" }, 429)
  }
  const body = await readBody(request)
  const code = clip(body?.code, 4)
  if (!roomCodeOk(code)) return json({ ok: false, error: "unknown room" }, 404)
  const key = await roomForCode(code)
  if (!key) return json({ ok: false, error: "unknown room" }, 404)
  return json({ ok: true, key })
}
