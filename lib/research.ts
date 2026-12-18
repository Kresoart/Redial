import { grokJSON, hasXaiKey } from "./grok"
import { cachedResearch, rememberResearch, saveSessionFields } from "./store"
import { asArray, asObject, clip, httpUrl, sentences, topicKey } from "./text"
import type { Research, Session } from "./types"
import { language } from "./languages"

const BUDGET_MS = 28_000

export type ResearchResult =
  | { ok: true; cached: boolean; research: Research }
  | { ok: false }

export async function researchCall(session: Session, topic: string): Promise<ResearchResult> {
  const cleanTopic = clip(topic, 240)
  if (!session.lookup || !cleanTopic) return { ok: false }
  const coach = language(session.coach_lang, "en")
  const key = topicKey(cleanTopic, coach.id)
  const cached = await cachedResearch(key)
  if (cached) {
    await saveSessionFields(session.id, {
      research: cached,
      topic: cleanTopic,
      status: session.status === "pending" ? "live" : session.status,
    })
    return { ok: true, cached: true, research: cached }
  }

  const deadline = Date.now() + BUDGET_MS
  const left = () => Math.max(0, deadline - Date.now())
  let research = await fromApify(cleanTopic, coach.name, left)
  if (!research && left() > 1500) research = await fromOlostep(cleanTopic, coach.name, left())
  if (!research) return { ok: false }

  await rememberResearch(key, research)
  await saveSessionFields(session.id, {
    research,
    topic: cleanTopic,
    status: session.status === "pending" ? "live" : session.status,
  })
  return { ok: true, cached: false, research }
}

async function fromOlostep(topic: string, coachName: string, budget: number): Promise<Research | null> {
  const key = process.env.OLOSTEP_API_KEY?.trim()
  if (!key || budget < 1500) return null
  try {
    const response = await fetch("https://api.olostep.com/v1/answers", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        task: `Someone in Vienna needs to: ${topic}. What should they know and have ready before the phone call? Prefer official sources (wien.gv.at, oesterreich.gv.at). Write key_facts as at most 5 short sentences in ${coachName}. Each sentence must be speakable in one breath. Keep office names and document names in German. Do not invent phone numbers.`,
        json_format: {
          key_facts: "",
          what_to_have_ready: "",
          who_to_contact: "",
          opening_hours: "",
        },
      }),
      signal: AbortSignal.timeout(Math.min(budget - 400, 9000)),
    })
    if (!response.ok) return null
    const payload = asObject(await response.json())
    const result = asObject(payload?.result)
    const parsed = parseMaybeJSON(result?.json_content)
    const sources = asArray(result?.sources).map(httpUrl).filter(Boolean).slice(0, 5)
    return shapeResearch(topic, parsed, sources)
  } catch {
    return null
  }
}

async function fromApify(
  topic: string,
  coachName: string,
  left: () => number,
): Promise<Research | null> {
  const token = process.env.APIFY_TOKEN?.trim()
  if (!token || left() < 1200) return null
  try {
    const url = new URL("https://rag-web-browser.apify.actor/search")
    url.searchParams.set("query", `${topic} Wien site:wien.gv.at OR site:oesterreich.gv.at`)
    url.searchParams.set("maxResults", "2")
    url.searchParams.set("scrapingTool", "raw-http")
    url.searchParams.set("maxRequestRetries", "0")
    // Apify returns whatever pages finished before this. Our own abort sits a few seconds later.
    const apifySecs = Math.max(8, Math.min(22, Math.floor(left() / 1000) - 4))
    url.searchParams.set("requestTimeoutSecs", String(apifySecs))
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(Math.max(800, left() - 200)),
    })
    if (!response.ok) return null
    const payload = (await response.json()) as unknown
    const rows = Array.isArray(payload) ? payload : asArray(asObject(payload)?.results)
    const snippets: string[] = []
    const sources: string[] = []
    for (const row of rows) {
      const record = asObject(row)
      if (!record) continue
      const meta = asObject(record.metadata)
      const search = asObject(record.searchResult)
      const source = httpUrl(meta?.url || search?.url || record.url)
      if (source) sources.push(source)
      const markdown = clip(record.markdown || record.text || search?.description || meta?.description, 700)
      const line = markdown.replace(/[#>*_`[\]]/g, " ").replace(/\s+/g, " ").trim()
      if (line) snippets.push(line.slice(0, 280))
    }
    if (!snippets.length) return null
    if (hasXaiKey() && left() > 1800) {
      const summary = await grokJSON({
        timeoutMs: Math.min(left() - 200, 4000),
        maxTokens: 500,
        system: `Summarise office facts for a phone call in Vienna. Write in ${coachName}. Return JSON with key_facts (string, max 5 short sentences), what_to_have_ready, who_to_contact, opening_hours. Use only the notes. If a fact is missing, leave it empty. Do not invent numbers.`,
        user: snippets.join("\n\n"),
      })
      const shaped = shapeResearch(topic, summary, sources.slice(0, 5))
      if (shaped) return shaped
    }
    return {
      topic,
      facts: snippets.slice(0, 5),
      sources: sources.slice(0, 5),
      what_to_have_ready: [],
      who_to_contact: "",
      opening_hours: "",
    }
  } catch {
    return null
  }
}

function parseMaybeJSON(value: unknown): Record<string, unknown> | null {
  const object = asObject(value)
  if (object) return object
  if (typeof value !== "string" || !value.trim()) return null
  try {
    return asObject(JSON.parse(value))
  } catch {
    return null
  }
}

function shapeResearch(topic: string, parsed: Record<string, unknown> | null, sources: string[]): Research | null {
  if (!parsed) return null
  const facts = [
    ...sentences(parsed.key_facts, 5),
    ...sentences(parsed.who_to_contact, 1),
    ...sentences(parsed.opening_hours, 1),
  ].slice(0, 5)
  const ready = sentences(parsed.what_to_have_ready, 5)
  if (!facts.length && !ready.length) return null
  return {
    topic,
    facts,
    sources: sources.slice(0, 5),
    what_to_have_ready: ready,
    who_to_contact: sentences(parsed.who_to_contact, 1)[0] ?? "",
    opening_hours: sentences(parsed.opening_hours, 1)[0] ?? "",
  }
}
