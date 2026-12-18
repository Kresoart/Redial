import { connection } from "next/server"
import { json } from "@/lib/http"
import { latestForBoard, toBoard } from "@/lib/store"

export async function GET(request: Request) {
  await connection()
  const key = new URL(request.url).searchParams.get("k") ?? ""
  if (!/^[\w-]{16,80}$/.test(key)) return json({ ok: true, session: null })
  const session = await latestForBoard(key)
  return json({ ok: true, session: session ? toBoard(session) : null })
}
