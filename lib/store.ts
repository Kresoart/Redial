import { randomBytes, timingSafeEqual } from "node:crypto"
import { sql } from "./db"
import { roomKeyOk } from "./room"
import type { BoardSession, CallPlan, Decision, Learner, PublicSession, Report, Research, Scene, Session, SessionStatus, Turn } from "./types"

type SessionRow = {
  id: string
  token: string
  caller_id: string
  status: string
  sample: boolean
  coach_lang: string
  call_lang: string
  scenario: string
  topic: string
  name: string
  scenes: unknown
  research: unknown
  report: unknown
  turns: unknown
  board_key: string
  plan: unknown
  decision: unknown
  lookup: boolean
  voice: string
  created_at: Date | string
  updated_at: Date | string
}

type LearnerRow = {
  caller_id: string
  secret: string
  name: string
  level: string
  weak_spots: unknown
  upcoming_call: string
  coach_lang: string
  call_lang: string
  updated_at: Date | string
}

type ResearchCacheRow = {
  research: unknown
  cached_at: Date | string
}

function asIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value)
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T
    } catch {
      return fallback
    }
  }
  return value as T
}

function mapSession(row: SessionRow): Session {
  const status = row.status === "live" || row.status === "done" ? (row.status as SessionStatus) : "pending"
  return {
    id: row.id,
    token: row.token,
    caller_id: row.caller_id,
    status,
    sample: Boolean(row.sample),
    coach_lang: row.coach_lang,
    call_lang: row.call_lang,
    scenario: row.scenario,
    topic: row.topic,
    name: row.name,
    scenes: parseJson<Scene[]>(row.scenes, []),
    research: parseJson<Research | null>(row.research, null),
    report: parseJson<Report | null>(row.report, null),
    turns: parseJson<Turn[]>(row.turns, []),
    board_key: row.board_key ?? "",
    plan: parseJson<CallPlan | null>(row.plan, null),
    decision: parseJson<Decision | null>(row.decision, null),
    lookup: Boolean(row.lookup),
    voice: row.voice === "male" ? "male" : "female",
    created_at: asIso(row.created_at),
    updated_at: asIso(row.updated_at),
  }
}

function mapLearner(row: LearnerRow): Learner {
  return {
    caller_id: row.caller_id,
    secret: row.secret ?? "",
    name: row.name,
    level: row.level,
    weak_spots: parseJson<string[]>(row.weak_spots, []),
    upcoming_call: row.upcoming_call,
    coach_lang: row.coach_lang,
    call_lang: row.call_lang,
    updated_at: asIso(row.updated_at),
  }
}

export function newId(): string {
  return randomBytes(12).toString("base64url")
}

export function tokensMatch(given: string, expected: string): boolean {
  const left = Buffer.from(given)
  const right = Buffer.from(expected)
  if (left.length === 0 || left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

export function toPublic(session: Session): PublicSession {
  return {
    id: session.id,
    caller_id: session.caller_id,
    status: session.status,
    sample: session.sample,
    coach_lang: session.coach_lang,
    call_lang: session.call_lang,
    scenario: session.scenario,
    topic: session.topic,
    name: session.name,
    scenes: session.scenes,
    research: session.research,
    report: session.report,
    plan: session.plan,
    decision: session.decision,
    lookup: session.lookup,
    voice: session.voice,
    created_at: session.created_at,
    updated_at: session.updated_at,
  }
}

export function toBoard(session: Session): BoardSession {
  const pub = toPublic(session)
  return {
    id: pub.id,
    status: pub.status,
    sample: pub.sample,
    coach_lang: pub.coach_lang,
    call_lang: pub.call_lang,
    scenario: pub.scenario,
    topic: pub.topic,
    name: pub.name,
    scenes: pub.scenes,
    research: pub.research,
    report: pub.report,
    plan: pub.plan,
    decision: pub.decision,
    lookup: pub.lookup,
    voice: pub.voice,
    created_at: pub.created_at,
    updated_at: pub.updated_at,
    turns: session.turns,
  }
}

export async function insertSession(session: Session): Promise<Session> {
  await sql(
    `insert into sessions (
      id, token, caller_id, status, sample, coach_lang, call_lang,
      scenario, topic, name, scenes, research, report, turns, board_key, plan, decision, lookup, voice, created_at, updated_at
    ) values (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb, $15, $16::jsonb, $17::jsonb, $18, $19, $20::timestamptz, $21::timestamptz
    )`,
    [
      session.id,
      session.token,
      session.caller_id,
      session.status,
      session.sample,
      session.coach_lang,
      session.call_lang,
      session.scenario,
      session.topic,
      session.name,
      JSON.stringify(session.scenes),
      session.research ? JSON.stringify(session.research) : null,
      session.report ? JSON.stringify(session.report) : null,
      JSON.stringify(session.turns),
      session.board_key,
      session.plan ? JSON.stringify(session.plan) : null,
      session.decision ? JSON.stringify(session.decision) : null,
      session.lookup,
      session.voice,
      session.created_at,
      session.updated_at,
    ],
  )
  return session
}

export async function findSession(id: string): Promise<Session | null> {
  const rows = await sql<SessionRow>("select * from sessions where id = $1 limit 1", [id])
  return rows[0] ? mapSession(rows[0]) : null
}

export async function saveSessionFields(
  id: string,
  patch: Partial<Pick<Session, "status" | "topic" | "name" | "scenes" | "research" | "report" | "turns" | "plan" | "decision">>,
): Promise<Session | null> {
  const current = await findSession(id)
  if (!current) return null
  const next: Session = {
    ...current,
    ...patch,
    updated_at: new Date().toISOString(),
  }
  await sql(
    `update sessions set
      status = $2,
      topic = $3,
      name = $4,
      scenes = $5::jsonb,
      research = $6::jsonb,
      report = $7::jsonb,
      turns = $8::jsonb,
      plan = $9::jsonb,
      decision = $10::jsonb,
      updated_at = $11::timestamptz
    where id = $1`,
    [
      id,
      next.status,
      next.topic,
      next.name,
      JSON.stringify(next.scenes),
      next.research ? JSON.stringify(next.research) : null,
      next.report ? JSON.stringify(next.report) : null,
      JSON.stringify(next.turns),
      next.plan ? JSON.stringify(next.plan) : null,
      next.decision ? JSON.stringify(next.decision) : null,
      next.updated_at,
    ],
  )
  return next
}

export async function latestForBoard(boardKey: string): Promise<Session | null> {
  if (!roomKeyOk(boardKey)) return null
  const rows = await sql<SessionRow>(
    `select * from sessions
     where board_key = $1
       and (
         status <> 'pending'
         or jsonb_array_length(scenes) > 0
         or research is not null
         or plan is not null
         or decision is not null
       )
     order by updated_at desc
     limit 1`,
    [boardKey],
  )
  return rows[0] ? mapSession(rows[0]) : null
}

export async function createRoom(code: string, boardKey: string): Promise<boolean> {
  try {
    await sql("insert into rooms (code, board_key) values ($1, $2)", [code, boardKey])
    return true
  } catch {
    return false
  }
}

export async function roomForCode(code: string): Promise<string | null> {
  const rows = await sql<{ board_key: string }>("select board_key from rooms where code = $1 limit 1", [code])
  return rows[0]?.board_key ?? null
}

export async function findLearner(callerId: string): Promise<Learner | null> {
  const rows = await sql<LearnerRow>("select * from learners where caller_id = $1 limit 1", [callerId])
  return rows[0] ? mapLearner(rows[0]) : null
}

function validSecret(secret: string): boolean {
  return /^[\w-]{16,80}$/.test(secret)
}

export async function upsertLearner(patch: Partial<Learner> & { caller_id: string; secret: string }): Promise<Learner | null> {
  if (!validSecret(patch.secret)) return null
  const existing = await findLearner(patch.caller_id)
  if (existing?.secret && !tokensMatch(patch.secret, existing.secret)) return null
  const mergedWeak = patch.weak_spots?.length
    ? [...new Set([...patch.weak_spots, ...(existing?.weak_spots ?? [])].map((item) => item.trim()).filter(Boolean))].slice(0, 6)
    : existing?.weak_spots ?? []
  const learner: Learner = {
    caller_id: patch.caller_id,
    secret: existing?.secret || patch.secret,
    name: patch.name || existing?.name || "",
    level: patch.level || existing?.level || "",
    weak_spots: mergedWeak,
    upcoming_call: patch.upcoming_call || existing?.upcoming_call || "",
    coach_lang: patch.coach_lang || existing?.coach_lang || "en",
    call_lang: patch.call_lang || existing?.call_lang || "de",
    updated_at: new Date().toISOString(),
  }
  await sql(
    `insert into learners (
      caller_id, secret, name, level, weak_spots, upcoming_call, coach_lang, call_lang, updated_at
    ) values (
      $1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9::timestamptz
    )
    on conflict (caller_id) do update set
      secret = case when learners.secret = '' then excluded.secret else learners.secret end,
      name = excluded.name,
      level = excluded.level,
      weak_spots = excluded.weak_spots,
      upcoming_call = excluded.upcoming_call,
      coach_lang = excluded.coach_lang,
      call_lang = excluded.call_lang,
      updated_at = excluded.updated_at
    where learners.secret = '' or learners.secret = excluded.secret`,
    [
      learner.caller_id,
      learner.secret,
      learner.name,
      learner.level,
      JSON.stringify(learner.weak_spots),
      learner.upcoming_call,
      learner.coach_lang,
      learner.call_lang,
      learner.updated_at,
    ],
  )
  const saved = await findLearner(patch.caller_id)
  if (!saved || !tokensMatch(patch.secret, saved.secret)) return null
  return saved
}

export async function mergeLearner(callerId: string, patch: Partial<Learner>): Promise<void> {
  const existing = await findLearner(callerId)
  if (!existing?.secret) return
  await upsertLearner({
    ...patch,
    caller_id: callerId,
    secret: existing.secret,
  })
}

export async function rememberResearch(key: string, research: Research): Promise<void> {
  await sql(
    `insert into research_cache (cache_key, research, cached_at)
     values ($1, $2::jsonb, now())
     on conflict (cache_key) do update set
       research = excluded.research,
       cached_at = excluded.cached_at`,
    [key, JSON.stringify(research)],
  )
}

export async function cachedResearch(key: string): Promise<Research | null> {
  const rows = await sql<ResearchCacheRow>(
    "select research, cached_at from research_cache where cache_key = $1 limit 1",
    [key],
  )
  const hit = rows[0]
  if (!hit) return null
  const age = Date.now() - new Date(hit.cached_at).getTime()
  if (Number.isNaN(age) || age > 12 * 60 * 60 * 1000) return null
  return parseJson<Research | null>(hit.research, null)
}
