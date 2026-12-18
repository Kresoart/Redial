import { language, type Language } from "./languages"
import { grokJSON } from "./grok"
import { asArray, asObject, clip, httpUrl } from "./text"
import type { Mistake, Report, Scene, Session } from "./types"

export async function buildReport(session: Session): Promise<Report> {
  const coach = language(session.coach_lang, "en")
  const call = language(session.call_lang, "en")
  const generated = await grokJSON({
    timeoutMs: 22_000,
    maxTokens: 1400,
    system: reportSystem(coach, call),
    user: JSON.stringify({
      topic: session.topic,
      scenes: session.scenes,
      research: session.research,
    }),
  })
  const cleaned = generated ? sanitizeReport(generated, coach) : null
  return cleaned ?? fallbackReport(session, coach)
}

function reportSystem(coach: Language, call: Language): string {
  return [
    "You write a pocket cheat sheet after a phone-call rehearsal in Vienna.",
    `The caller speaks ${coach.name} (${coach.native}). Explain in ${coach.name}.`,
    `The real call is in ${call.name} (${call.native}). Lines they must say are in ${call.name}, short enough to read aloud.`,
    call.id === "de"
      ? "Use Austrian German for those lines: Sie at an office, du only at a Würstelstand. Jänner, Stiege, Top, Meldezettel, Kaution."
      : "Keep Vienna office names in German when the clerk would say them.",
    "Do not invent phone numbers, fees, or opening hours. Use only the research object. If a source was not provided, leave source_url empty.",
    "Return JSON with cheat_sheet (max 6: say, mean, when), what_to_have_ready (max 5: item, why, source_url), corrections (max 6: said, correct, note), austrian_words (max 5: word, meaning, instead_of), flashcards (max 6: front, back), next_step (one sentence).",
    `say, correct, word, and flashcard front are in ${call.name}. mean, when, why, note, meaning, instead_of, flashcard back, and next_step are in ${coach.name}.`,
  ].join(" ")
}

function sanitizeReport(raw: Record<string, unknown>, coach: Language): Report | null {
  const phrases = asArray(raw.cheat_sheet)
    .map((item) => {
      const row = asObject(item)
      if (!row) return null
      const say = clip(row.say || row.de, 220)
      const mean = clip(row.mean || row.en, 220)
      if (!say) return null
      return { say, mean, when: clip(row.when, 160) }
    })
    .filter((item) => item !== null)
    .slice(0, 6)
  const ready = asArray(raw.what_to_have_ready)
    .map((item) => {
      const row = asObject(item)
      if (!row) {
        const text = clip(item, 180)
        return text ? { item: text, why: "", source_url: "" } : null
      }
      const label = clip(row.item, 180)
      if (!label) return null
      return { item: label, why: clip(row.why, 180), source_url: httpUrl(row.source_url) }
    })
    .filter((item) => item !== null)
    .slice(0, 5)
  const corrections = asArray(raw.corrections).map(mistake).filter((item) => item.said || item.correct).slice(0, 6)
  const words = asArray(raw.austrian_words)
    .map((item) => {
      const row = asObject(item)
      if (!row) return null
      const word = clip(row.word, 80)
      if (!word) return null
      return { word, meaning: clip(row.meaning, 160), instead_of: clip(row.instead_of, 80) }
    })
    .filter((item) => item !== null)
    .slice(0, 5)
  const cards = asArray(raw.flashcards)
    .map((item) => {
      const row = asObject(item)
      if (!row) return null
      const front = clip(row.front, 180)
      const back = clip(row.back, 180)
      if (!front || !back) return null
      return { front, back }
    })
    .filter((item) => item !== null)
    .slice(0, 6)
  if (!phrases.length && !corrections.length) return null
  return {
    cheat_sheet: phrases,
    what_to_have_ready: ready,
    corrections,
    austrian_words: words,
    flashcards: cards,
    next_step: clip(raw.next_step, 220) || coach.nextStep,
    source: "grok",
  }
}

function mistake(value: unknown): Mistake {
  const row = asObject(value)
  if (!row) return { said: clip(value, 180), correct: "", note: "" }
  return { said: clip(row.said, 180), correct: clip(row.correct, 180), note: clip(row.note, 180) }
}

export function fallbackReport(session: Session, coach = language(session.coach_lang, "en")): Report {
  const phrases = session.scenes
    .map((scene) => scene.key_sentence)
    .filter(Boolean)
    .slice(0, 6)
    .map((say) => ({ say, mean: "", when: sceneTitle(session.scenes, say) }))
  const corrections = session.scenes.flatMap((scene) => scene.mistakes).slice(0, 6)
  const cards = [
    ...corrections.map((item) => ({ front: item.said || item.correct, back: item.correct || item.note })),
    ...session.scenes.flatMap((scene) => scene.new_words).map((item) => ({ front: item.word, back: item.meaning })),
  ]
    .filter((item) => item.front && item.back)
    .slice(0, 6)
  const ready = (session.research?.what_to_have_ready ?? []).slice(0, 5).map((item, index) => ({
    item,
    why: "",
    source_url: session.research?.sources[index] ?? session.research?.sources[0] ?? "",
  }))
  return {
    cheat_sheet: phrases,
    what_to_have_ready: ready,
    corrections,
    austrian_words: session.scenes.flatMap((scene) => scene.new_words).slice(0, 5).map((item) => ({
      word: item.word,
      meaning: item.meaning,
      instead_of: "",
    })),
    flashcards: cards,
    next_step: coach.nextStep,
    source: "rehearsal",
  }
}

function sceneTitle(scenes: Scene[], sentence: string): string {
  return scenes.find((scene) => scene.key_sentence === sentence)?.title ?? ""
}

export function sampleReport(coach: Language, call: Language): Report {
  return {
    cheat_sheet: [
      { say: call.lines.hello, mean: coach.lines.hello, when: coach.lines.whenHello },
      { say: call.lines.problem, mean: coach.lines.problem, when: coach.lines.whenProblem },
      { say: call.lines.please, mean: coach.lines.please, when: coach.lines.whenPlease },
    ],
    what_to_have_ready: [
      { item: coach.lines.readyItem, why: coach.lines.readyWhy, source_url: "https://www.wien.gv.at/" },
    ],
    corrections: [{ said: call.lines.wrong, correct: call.lines.better, note: coach.lines.note }],
    austrian_words: [{ word: "die Kaution", meaning: coach.lines.deposit, instead_of: coach.id === "de" ? "das Pfand" : "" }],
    flashcards: [
      { front: call.lines.better, back: coach.lines.better },
      { front: "die Kaution", back: coach.lines.deposit },
    ],
    next_step: coach.nextStep,
    source: "rehearsal",
  }
}
