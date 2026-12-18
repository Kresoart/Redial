import { connection } from "next/server"
import { json } from "@/lib/http"
import { findSession, toPublic } from "@/lib/store"

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  await connection()
  const { id } = await context.params
  if (!/^[A-Za-z0-9_-]{8,32}$/.test(id)) return json({ ok: false, error: "not found" }, 404)
  const session = await findSession(id)
  if (!session) return json({ ok: false, error: "not found" }, 404)
  return json({ ok: true, session: toPublic(session) })
}
