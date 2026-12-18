import { clip } from "./text"

export function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  })
}

export function crossSite(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site")
  if (site && site !== "same-origin" && site !== "none") {
    return json({ ok: false, error: "cross-site" }, 403)
  }
  return null
}

export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const declared = Number(request.headers.get("content-length") || 0)
  if (declared > 100_000) return null
  try {
    const text = await request.text()
    if (!text) return {}
    if (text.length > 100_000) return null
    const parsed = JSON.parse(text) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {}
    return parsed as Record<string, unknown>
  } catch {
    return null
  }
}

const hits = new Map<string, number[]>()

export function allow(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < windowMs)
  if (recent.length >= limit) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)
  return true
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  return clip(forwarded || "local", 80) || "local"
}

export function sessionToken(request: Request): string {
  return request.headers.get("x-session-token")?.trim() ?? ""
}
