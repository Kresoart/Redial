import { connection } from "next/server"
import { json } from "@/lib/http"
import { latestBoard, toPublic } from "@/lib/store"

export async function GET() {
  await connection()
  const session = await latestBoard()
  return json({ ok: true, session: session ? toPublic(session) : null })
}
