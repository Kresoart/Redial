export function clip(value: unknown, max = 280): string {
  if (typeof value !== "string") return ""
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max)
}

export function httpUrl(value: unknown): string {
  const raw = clip(value, 400)
  if (!raw) return ""
  try {
    const url = new URL(raw)
    if (url.protocol !== "http:" && url.protocol !== "https:") return ""
    return url.toString()
  } catch {
    return ""
  }
}

export function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function sentences(value: unknown, max = 5): string[] {
  const raw = clip(value, 2000)
  if (!raw) return []
  const parts = raw
    .split(/\n+|•|·|(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 1)
  const unique: string[] = []
  for (const part of parts) {
    const line = part.slice(0, 220)
    if (!unique.includes(line)) unique.push(line)
    if (unique.length >= max) break
  }
  return unique
}

export function topicKey(topic: string, coach: string): string {
  return `${coach}|${topic.toLowerCase().replace(/\s+/g, " ").trim()}`
}
