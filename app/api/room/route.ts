import { connection } from "next/server"
import { allow, clientIp, crossSite, json } from "@/lib/http"
import { newBoardKey, newRoomCode } from "@/lib/room"
import { createRoom } from "@/lib/store"

export async function POST(request: Request) {
  await connection()
  const blocked = crossSite(request)
  if (blocked) return blocked
  const ip = clientIp(request)
  if (!allow(`room:${ip}`, 20, 60 * 60 * 1000) || !allow("room:global", 200, 60 * 60 * 1000)) {
    return json({ ok: false, error: "slow down" }, 429)
  }
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = newRoomCode()
    const key = newBoardKey()
    if (await createRoom(code, key)) return json({ ok: true, code, key })
  }
  return json({ ok: false, error: "no room" }, 503)
}
