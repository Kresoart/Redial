export function splitCaption(text: string): { line: string; gloss: string } {
  const clean = text.replace(/…$/, "").trim()
  const match = clean.match(/^(.+?[.!?])\s+(.+)$/)
  if (!match || match[2].trim().length < 8) return { line: clean, gloss: "" }
  return { line: match[1].trim(), gloss: match[2].trim() }
}
