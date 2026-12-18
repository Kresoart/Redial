"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import { language } from "@/lib/languages"
import { moveTitle, type BoardSession } from "@/lib/types"
import VoiceMark from "../orb"

export default function Board({ watch = false }: { watch?: boolean }) {
  const [session, setSession] = useState<BoardSession | null>(null)
  const [origin, setOrigin] = useState("")
  const [boardKey, setBoardKey] = useState("")
  const [now, setNow] = useState(0)

  useEffect(() => {
    const joined = new URLSearchParams(window.location.search).get("k") ?? ""
    const key = watch
      ? localStorage.getItem("redial.watch") || crypto.randomUUID()
      : joined
    if (watch) localStorage.setItem("redial.watch", key)
    if (!/^[\w-]{16,80}$/.test(key)) return
    const pull = () => {
      fetch(`/api/live?k=${encodeURIComponent(key)}`)
        .then((response) => response.json())
        .then((payload) => {
          setBoardKey(key)
          setOrigin(window.location.origin)
          setSession(payload.session ?? null)
        })
        .catch(() => {
          setBoardKey(key)
          setOrigin(window.location.origin)
        })
    }
    pull()
    const timer = window.setInterval(pull, 1000)
    const clock = window.setInterval(() => setNow(Date.now()), 500)
    return () => {
      window.clearInterval(timer)
      window.clearInterval(clock)
    }
  }, [watch])

  const coach = language(session?.coach_lang, "en")
  const call = language(session?.call_lang, "en")
  const corrections = session?.scenes.flatMap((scene) => scene.mistakes.map((mistake) => ({ ...mistake, title: scene.title }))) ?? []
  const report = session?.status === "done" && origin ? `${origin}/s/${session.id}` : ""
  const turns = session?.turns ?? []
  const latest = turns[turns.length - 1]
  const speaking = latest?.role === "assistant" && now - Date.parse(session?.updated_at || "") < 3500

  return (
    <main className="live">
      <div className="live-top">
        <Link className="brand" href="/">
          <span>Redial</span>
          <small>Wien</small>
        </Link>
        <span>{session ? `${coach.native} · ${call.native}` : ""}</span>
      </div>
      {watch && origin && boardKey ? (
        <div className="watch-invite">
          <QRCodeSVG value={`${origin}/?k=${boardKey}`} size={168} bgColor="#f3ecdf" fgColor="#1c1612" />
          <div>
            <strong>Scan with the phone you will talk on</strong>
            <p>This screen only watches. Start the call on the phone, and it shows up here.</p>
            <Link href="/">Make the call on this device</Link>
          </div>
        </div>
      ) : null}
      {!session ? <h1 className="wait">{watch ? "Waiting for the phone" : coach.headings.waiting}</h1> : (
        <>
          <div className="live-status">
            <VoiceMark live={speaking} />
            <h1>{session.topic || "Redial"} {session.sample ? <small>{coach.headings.sample}</small> : null}</h1>
          </div>
          <div className="transcript">
            {turns.length ? turns.map((turn, index) => (
              <p key={`${turn.role}-${index}`} className={turn.role === "user" ? "you" : "agent"} dir={turn.role === "user" ? call.dir : coach.dir}>{turn.text}</p>
            )) : <p className="you">…</p>}
          </div>
          <div className="board">
            <aside className="panel">
              <h2>The plan</h2>
              {session.plan?.focus ? <p className="focus">Start here: {session.plan.focus}</p> : null}
              {session.plan?.beats.length ? session.plan.beats.map((beat, index) => (
                <p className={session.decision && index + 1 === session.decision.beat && session.decision.move !== "ready" ? "beat on" : "beat"} key={`${beat.title}-${index}`}>
                  <b>{index + 1}</b> {beat.title}
                  {beat.goal ? <span>{beat.goal}</span> : null}
                </p>
              )) : <p className="fact">…</p>}
              <h2>{coach.headings.facts}</h2>
              {session.research?.facts?.length ? session.research.facts.map((fact) => <p className="fact" key={fact} dir={coach.dir}>{fact}</p>) : <p className="fact">…</p>}
              {session.research?.sources?.map((source) => <p key={source}><a href={source} target="_blank" rel="noopener noreferrer">{source.replace(/^https?:\/\//, "")}</a></p>)}
            </aside>
            <section>
              {session.decision ? (
                <article className="decision">
                  <div className="kicker">{moveTitle(session.decision.move)}</div>
                  {session.decision.line ? <div className="line" dir={call.dir} lang={call.id}>{session.decision.line}</div> : null}
                  {session.decision.reason ? <p dir={coach.dir}>{session.decision.reason}</p> : null}
                </article>
              ) : null}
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
