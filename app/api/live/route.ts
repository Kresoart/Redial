import { connection } from "next/server"
import { allow, clientIp, json } from "@/lib/http"
import { roomKeyOk } from "@/lib/room"
import { latestForBoard, toBoard } from "@/lib/store"

export async function GET(request: Request) {
  await connection()
  const ip = clientIp(request)
  if (!allow(`live:${ip}`, 120, 60 * 1000) || !allow("live:global", 2000, 60 * 60 * 1000)) {
    return json({ ok: false, session: null }, 429)
  }
  const key = new URL(request.url).searchParams.get("k") ?? ""
  if (!roomKeyOk(key)) return json({ ok: true, session: null })
  const session = await latestForBoard(key)
  return json({ ok: true, session: session ? toBoard(session) : null })
}
