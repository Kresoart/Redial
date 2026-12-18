import { asObject } from "./text"

const CHAT_URL = "https://api.x.ai/v1/chat/completions"
const VOICE_URLS = [
  "https://api.grok.com/v1/realtime/client_secrets",
  "https://api.x.ai/v1/realtime/client_secrets",
]

export function hasXaiKey(): boolean {
  return Boolean(process.env.XAI_API_KEY?.trim())
}

export async function grokJSON(options: {
  system: string
  user: string
  timeoutMs: number
  maxTokens?: number
}): Promise<Record<string, unknown> | null> {
  const key = process.env.XAI_API_KEY?.trim()
  if (!key) return null
  try {
    const response = await fetch(CHAT_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "grok-4.7",
        temperature: 0.3,
        max_tokens: options.maxTokens ?? 900,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: options.system },
          { role: "user", content: options.user },
        ],
      }),
      signal: AbortSignal.timeout(options.timeoutMs),
    })
    if (!response.ok) return null
    const payload = asObject(await response.json())
    const choice = Array.isArray(payload?.choices) ? payload.choices[0] : null
    const message = asObject(choice)
    const content = asObject(message?.message)?.content
    return parseJSONContent(content)
  } catch {
    return null
  }
}

export function parseJSONContent(content: unknown): Record<string, unknown> | null {
  if (asObject(content)) return asObject(content)
  if (typeof content !== "string") return null
  const trimmed = content.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim()
  try {
    return asObject(JSON.parse(trimmed))
  } catch {
    return null
  }
}

export async function mintVoiceToken(): Promise<{ value: string; expires_at: number } | null> {
  const key = process.env.XAI_API_KEY?.trim()
  if (!key) return null
  for (const url of VOICE_URLS) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${key}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ expires_after: { seconds: 300 } }),
        signal: AbortSignal.timeout(8000),
      })
      if (!response.ok) continue
      const payload = asObject(await response.json())
      const nested = asObject(payload?.client_secret)
      const value = typeof payload?.value === "string" ? payload.value : typeof nested?.value === "string" ? nested.value : ""
      const expires = Number(payload?.expires_at ?? nested?.expires_at ?? 0)
      if (value) return { value, expires_at: expires }
    } catch {
      continue
    }
  }
  return null
}
