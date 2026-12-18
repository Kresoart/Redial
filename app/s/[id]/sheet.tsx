"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { language } from "@/lib/languages"
import { moveTitle, type PublicSession } from "@/lib/types"

export default function Sheet() {
  const params = useParams<{ id: string }>()
  const [session, setSession] = useState<PublicSession | null>(null)
  const [missing, setMissing] = useState(false)
  const [flipped, setFlipped] = useState<number | null>(null)

  useEffect(() => {
    const id = params.id
    if (!id) return
    let stop = false
    const pull = () => {
      fetch(`/api/sessions/${id}`)
        .then((response) => {
          if (response.status === 404) {
            setMissing(true)
            return null
          }
          return response.json()
        })
        .then((payload) => {
          if (stop || !payload?.session) return
          setSession(payload.session)
        })
        .catch(() => undefined)
    }
    pull()
    const timer = window.setInterval(pull, 2000)
    return () => {
      stop = true
      window.clearInterval(timer)
    }
  }, [params.id])

  const coach = language(session?.coach_lang, "en")
  const call = language(session?.call_lang, "en")
  const report = session?.report

  if (missing) {
    return <main className="sheet"><h1>Redial</h1><p>{coach.headings.waiting}</p></main>
  }
  if (!session || !report) {
    return <main className="sheet" dir={coach.dir}><p>{coach.writing}</p></main>
  }

  return (
    <main className="sheet" dir={coach.dir} lang={coach.id}>
      <Link className="brand" href="/"><span>Redial</span><small>Wien</small></Link>
      <h1>{session.topic}</h1>
      {session.sample ? <p className="note">{coach.headings.sample}</p> : null}
      {session.decision ? (
        <p className="verdict">
          <b>{session.decision.move === "ready" ? moveTitle("ready") : "Not yet"}</b>
          {session.decision.line ? <span dir={call.dir} lang={call.id}>{session.decision.line}</span> : null}
        </p>
      ) : null}
      <p className="lede">{report.next_step}</p>
      <section className="section">
        <h2>{coach.headings.phrases}</h2>
        {report.cheat_sheet.map((phrase) => (
          <div className="phrase" key={phrase.say}>
            <strong dir={call.dir} lang={call.id}>{phrase.say}</strong>
            {phrase.mean ? <span>{phrase.mean}</span> : null}
            {phrase.when ? <div className="note">{phrase.when}</div> : null}
          </div>
        ))}
      </section>
      {report.what_to_have_ready.length ? (
        <section className="section">
          <h2>{coach.headings.ready}</h2>
          {report.what_to_have_ready.map((item) => (
            <div className="phrase" key={item.item}>
              <strong>{item.item}</strong>
              {item.why ? <span>{item.why}</span> : null}
              {item.source_url ? <div className="sources"><a href={item.source_url} target="_blank" rel="noopener noreferrer">{item.source_url.replace(/^https?:\/\//, "")}</a></div> : null}
            </div>
          ))}
        </section>
      ) : null}
      {report.corrections.length ? (
        <section className="section">
          <h2>{coach.headings.corrections}</h2>
          {report.corrections.map((item, index) => (
            <article className="card" key={`${item.said}-${index}`}>
              <div className="note">{coach.headings.said}</div>
              <div className="said" dir={call.dir} lang={call.id}>{item.said}</div>
              <div className="note">{coach.headings.better}</div>
              <div className="correct" dir={call.dir} lang={call.id}>{item.correct}</div>
              {item.note ? <p>{item.note}</p> : null}
            </article>
          ))}
        </section>
      ) : null}
      {report.austrian_words.length ? (
        <section className="section">
          <h2>{coach.headings.words}</h2>
          {report.austrian_words.map((word) => (
            <div className="phrase" key={word.word}>
              <strong dir="ltr">{word.word}</strong>
              <span>{word.meaning}</span>
              {word.instead_of ? <div className="note">{word.instead_of}</div> : null}
            </div>
          ))}
        </section>
      ) : null}
      {report.flashcards.length ? (
        <section className="section">
          <h2>{coach.headings.cards}</h2>
          <p className="note">{coach.headings.tap}</p>
          {report.flashcards.map((card, index) => (
            <button key={card.front} className="flip" type="button" onClick={() => setFlipped(flipped === index ? null : index)}>
              {flipped === index ? <span className="back" dir={coach.dir}>{card.back}</span> : <strong dir={call.dir} lang={call.id}>{card.front}</strong>}
            </button>
          ))}
        </section>
      ) : null}
    </main>
  )
}
