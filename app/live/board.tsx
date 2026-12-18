"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import Logo from "../logo"
import Waveform from "../wave"
import { splitCaption } from "@/lib/lines"
import { roomKeyOk } from "@/lib/room"
import type { BoardSession } from "@/lib/types"

export default function Board({ watch = false }: { watch?: boolean }) {
  const [session, setSession] = useState<BoardSession | null>(null)
  const [origin, setOrigin] = useState("")
  const [boardKey, setBoardKey] = useState("")
  const [roomCode, setRoomCode] = useState("")
  const [translate, setTranslate] = useState(true)
  const [seconds, setSeconds] = useState(0)
  const [hiddenId, setHiddenId] = useState("")
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const joined = new URLSearchParams(window.location.search).get("k") ?? ""
    let timer = 0
    let stopped = false
    const start = (key: string, code: string) => {
      if (stopped || !roomKeyOk(key)) return
      const pull = () => {
        fetch(`/api/live?k=${encodeURIComponent(key)}`)
          .then((response) => response.json())
          .then((payload) => {
            setBoardKey(key)
            setRoomCode(code)
            setOrigin(window.location.origin)
            setSession(payload.session ?? null)
          })
          .catch(() => {
            setBoardKey(key)
            setRoomCode(code)
            setOrigin(window.location.origin)
          })
      }
      pull()
      timer = window.setInterval(pull, 1000)
    }
    if (!watch) {
      start(joined, "")
    } else {
      const storedKey = localStorage.getItem("redial.watch") ?? ""
      const storedCode = localStorage.getItem("redial.room") ?? ""
      if (roomKeyOk(storedKey) && /^\d{4}$/.test(storedCode)) {
        start(storedKey, storedCode)
      } else {
        fetch("/api/room", { method: "POST" })
          .then((response) => response.json())
          .then((payload) => {
            if (!payload?.key || !payload?.code) return
            localStorage.setItem("redial.watch", payload.key)
            localStorage.setItem("redial.room", payload.code)
            start(payload.key, payload.code)
          })
          .catch(() => undefined)
      }
    }
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [watch])

  useEffect(() => {
    if (!session || session.status !== "live") return
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [session])

  const live = Boolean(session && session.status !== "pending" && session.id !== hiddenId)
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
  const turns = session?.turns ?? []
  const latest = turns[turns.length - 1]

  useEffect(() => {
    const log = logRef.current
    if (!log) return
    log.scrollTo({ top: log.scrollHeight, behavior: "smooth" })
  }, [session?.turns])
  const host = origin ? origin.replace(/^https?:\/\//, "") : ""

  if (!live) {
    return (
      <main className="stage-page">
        <Logo />
        <section className="invite">
          <div>
            <h1>Scan to start the call.</h1>
            <p className="sub">Point your phone camera at the code. The conversation shows up here as you speak, so everyone in the room can follow along.</p>
            <div className="steps">
              <article><b>01</b> Scan the code <span className="muted">with your phone camera</span></article>
              <article><b>02</b> Pick your languages <span className="muted">and add details if you like</span></article>
              <article><b>03</b> Start talking <span className="muted">the transcript appears here</span></article>
            </div>
          </div>
          {origin && boardKey ? (
            <div className="qr-wrap">
              <div className="finder">
                <i /><i /><i /><i />
                <QRCodeSVG value={`${origin}/?k=${boardKey}`} size={280} bgColor="#ffffff" fgColor="#17123A" />
              </div>
              <p className="code">No camera? Open {host}/join and enter <b>{roomCode}</b></p>
            </div>
          ) : null}
        </section>
        {boardKey ? <Link className="laptop" href={`/?k=${boardKey}`}>No phone? Run the call on this laptop →</Link> : null}
      </main>
    )
  }

  return (
    <main className="stage-page">
      <header className="live-head">
        <Logo />
        <div className="pills">
          <button className={translate ? "pill on" : "pill"} type="button" onClick={() => setTranslate((value) => !value)}>
            {translate ? "Translation on" : "Translation off"}
          </button>
          <button className="pill" type="button" onClick={() => setHiddenId(session?.id || "")}>End session</button>
        </div>
      </header>
      <div className="live-wave">
        <Waveform mode={latest?.role === "assistant" ? "speaking" : "listening"} level={latest?.role === "assistant" ? 0.7 : 0.3} />
        <p className="timer">{clock}</p>
      </div>
      <div className="thread" ref={logRef}>
        {turns.map((turn, index) => {
          const heard = turn.gloss ? { line: turn.text, gloss: turn.gloss } : splitCaption(turn.text)
          const label = turn.role === "user" ? "You" : (session?.topic || "Them")
          return (
            <article className={turn.role === "user" ? "bubble you" : "bubble them"} key={`${turn.role}-${index}`}>
              <span className="who">{label}</span>
              <p className="said-line">{heard.line}</p>
              {translate && heard.gloss ? <p className="tr">{heard.gloss}</p> : null}
            </article>
          )
        })}
      </div>
    </main>
  )
}
