"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import { language } from "@/lib/languages"
import type { PublicSession } from "@/lib/types"

export default function Board() {
  const [session, setSession] = useState<PublicSession | null>(null)
  const [origin, setOrigin] = useState("")

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("k") ?? ""
    if (!/^[\w-]{16,80}$/.test(key)) return
    const pull = () => {
      fetch(`/api/live?k=${encodeURIComponent(key)}`)
        .then((response) => response.json())
        .then((payload) => {
          setOrigin(window.location.origin)
          setSession(payload.session ?? null)
        })
        .catch(() => undefined)
    }
    pull()
    const timer = window.setInterval(pull, 2000)
    return () => window.clearInterval(timer)
  }, [])

  const coach = language(session?.coach_lang, "en")
  const call = language(session?.call_lang, "en")
  const corrections = session?.scenes.flatMap((scene) => scene.mistakes.map((mistake) => ({ ...mistake, title: scene.title }))) ?? []
  const report = session?.status === "done" && origin ? `${origin}/s/${session.id}` : ""

  return (
    <main className="live">
      <div className="live-top">
        <Link className="brand" href="/">
          <span>Redial</span>
          <small>Wien</small>
        </Link>
        <span>{session ? `${coach.native} · ${call.native}` : ""}</span>
      </div>
      {!session ? <h1 className="wait">{coach.headings.waiting}</h1> : (
        <>
          <h1>{session.topic || "Redial"} {session.sample ? <small>{coach.headings.sample}</small> : null}</h1>
          <div className="board">
            <aside className="panel">
              <h2>{coach.headings.facts}</h2>
              {session.research?.facts?.length ? session.research.facts.map((fact) => <p className="fact" key={fact} dir={coach.dir}>{fact}</p>) : <p className="fact">…</p>}
              {session.research?.sources?.map((source) => <p key={source}><a href={source} target="_blank" rel="noopener noreferrer">{source.replace(/^https?:\/\//, "")}</a></p>)}
            </aside>
            <section>
              {corrections.map((item, index) => (
                <article className="correction" key={`${item.said}-${index}`}>
                  <div className="said" dir={call.dir} lang={call.id}>{item.said}</div>
                  <span className="correct" dir={call.dir} lang={call.id}>{item.correct}</span>
                  {item.note ? <p dir={coach.dir}>{item.note}</p> : null}
                </article>
              ))}
              {report ? (
                <div className="qr">
                  <QRCodeSVG value={report} size={220} bgColor="#f3ecdf" fgColor="#1c1612" />
                  <strong>{coach.sheetReady}</strong>
                </div>
              ) : null}
            </section>
          </div>
        </>
      )}
    </main>
  )
}
