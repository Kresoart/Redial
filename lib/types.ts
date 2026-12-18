export type Mistake = { said: string; correct: string; note: string }
export type Vocab = { word: string; meaning: string }
export type Scene = {
  title: string
  mistakes: Mistake[]
  new_words: Vocab[]
  key_sentence: string
  saved_at: string
}
export type Research = {
  topic: string
  facts: string[]
  sources: string[]
  what_to_have_ready: string[]
  who_to_contact: string
  opening_hours: string
}
export type Phrase = { say: string; mean: string; when: string }
export type ReadyItem = { item: string; why: string; source_url: string }
export type LocalWord = { word: string; meaning: string; instead_of: string }
export type Card = { front: string; back: string }
export type Report = {
  cheat_sheet: Phrase[]
  what_to_have_ready: ReadyItem[]
  corrections: Mistake[]
  austrian_words: LocalWord[]
  flashcards: Card[]
  next_step: string
  source: "grok" | "rehearsal"
}
export type Turn = { role: "user" | "assistant"; text: string }
export type SessionStatus = "pending" | "live" | "done"
export type Session = {
  id: string
  token: string
  caller_id: string
  status: SessionStatus
  sample: boolean
  coach_lang: string
  call_lang: string
  scenario: string
  topic: string
  name: string
  scenes: Scene[]
  research: Research | null
  report: Report | null
  turns: Turn[]
  board_key: string
  created_at: string
  updated_at: string
}
export type Learner = {
  caller_id: string
  secret: string
  name: string
  level: string
  weak_spots: string[]
  upcoming_call: string
  coach_lang: string
  call_lang: string
  updated_at: string
}
export type PublicSession = Omit<Session, "token" | "turns" | "board_key">
export type BoardSession = Omit<PublicSession, "caller_id"> & { turns: Turn[] }

export const SCENARIOS = [
  { id: "hausverwaltung", title: "Hausverwaltung", detail: "Deposit, repairs, keys" },
  { id: "magistrat", title: "Magistrat", detail: "Registration, documents" },
  { id: "wuerstelstand", title: "Würstelstand", detail: "Order, small talk" },
  { id: "other", title: "Something else", detail: "You name the call" },
] as const

export function scenarioTitle(id: string): string {
  return SCENARIOS.find((item) => item.id === id)?.title ?? "Phone call"
}
