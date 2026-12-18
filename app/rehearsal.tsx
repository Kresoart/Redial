"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { PcmPlayer, startMic } from "./audio"
import VoiceMark from "./orb"
import { LANGUAGES, language, withName } from "@/lib/languages"
import { SCENARIOS, moveTitle } from "@/lib/types"
import type { PublicSession } from "@/lib/types"

type Phase = "idle" | "connecting" | "live" | "ending" | "done"
type Caption = { role: "you" | "agent"; text: string }

export default function Rehearsal() {
  const [callerId, setCallerId] = useState("")
  const [name, setName] = useState("")
  const [coachLang, setCoachLang] = useState("en")
  const [callLang, setCallLang] = useState("de")
  const [scenario, setScenario] = useState("")
  const [topic, setTopic] = useState("")
  const [lookup, setLookup] = useState(false)
  const [welcome, setWelcome] = useState("")
  const [phase, setPhase] = useState<Phase>("idle")
  const [notice, setNotice] = useState("")
  const [captions, setCaptions] = useState<Caption[]>([])
  const [draft, setDraft] = useState("")
  const [board, setBoard] = useState<PublicSession | null>(null)
  const [reportPath, setReportPath] = useState("")
  const [searching, setSearching] = useState(false)
  const [boardKey, setBoardKey] = useState("")
  const [secret, setSecret] = useState("")
  const socket = useRef<WebSocket | null>(null)
  const stopMic = useRef<(() => void) | null>(null)
  const player = useRef<PcmPlayer | null>(null)
  const token = useRef("")
  const sessionId = useRef("")
  const partial = useRef("")
  const captionTimer = useRef(0)
  const lookupSent = useRef(false)
  const pendingFacts = useRef("")

  const coach = language(coachLang, "en")
  const call = language(callLang, "en")

  useEffect(() => {
    let active = true
    const storedCaller = localStorage.getItem("redial.caller") || localStorage.getItem("generalprobe.caller") || crypto.randomUUID()
    localStorage.setItem("redial.caller", storedCaller)
    const joined = new URLSearchParams(window.location.search).get("k") ?? ""
    const storedBoard = /^[\w-]{16,80}$/.test(joined) ? joined : localStorage.getItem("redial.board") || crypto.randomUUID()
    localStorage.setItem("redial.board", storedBoard)
    const storedSecret = localStorage.getItem("redial.secret") || crypto.randomUUID()
    localStorage.setItem("redial.secret", storedSecret)
    const storedCoach = localStorage.getItem("redial.coach") || localStorage.getItem("generalprobe.coach")
    const storedCall = localStorage.getItem("redial.callIn")
    const storedName = localStorage.getItem("redial.name") || localStorage.getItem("generalprobe.name") || ""

    fetch(`/api/learner?caller_id=${encodeURIComponent(storedCaller)}&secret=${encodeURIComponent(storedSecret)}`)
      .then((response) => response.json())
      .then((payload) => {
        if (!active) return
        setCallerId(storedCaller)
        setBoardKey(storedBoard)
        setSecret(storedSecret)
        if (storedCoach) setCoachLang(storedCoach)
        else if (payload?.seen_before && payload.coach_lang) setCoachLang(payload.coach_lang)
        if (storedCall) setCallLang(storedCall)
        if (storedName) setName(storedName)
        else if (payload?.seen_before && payload.name) setName(payload.name)
        if (payload?.seen_before) {
          const spoken = language(storedCoach || payload.coach_lang, "en")
          setWelcome(payload.name ? withName(spoken.welcomeNamed, payload.name) : spoken.welcomeBare)
        }
      })
      .catch(() => {
        if (!active) return
        setCallerId(storedCaller)
        setBoardKey(storedBoard)
        setSecret(storedSecret)
        if (storedCoach) setCoachLang(storedCoach)
        if (storedCall) setCallLang(storedCall)
        if (storedName) setName(storedName)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    return () => {
      stopMic.current?.()
      player.current?.stop()
      socket.current?.close()
    }
  }, [])

  useEffect(() => {
    if (phase === "idle" || !sessionId.current) return
    const pull = () => {
      fetch(`/api/sessions/${sessionId.current}`)
        .then((response) => response.json())
        .then((payload) => {
          if (payload?.session) setBoard(payload.session)
        })
        .catch(() => undefined)
    }
    pull()
    const timer = window.setInterval(pull, 2000)
    return () => window.clearInterval(timer)
  }, [phase])

  function remember() {
    localStorage.setItem("redial.coach", coachLang)
    localStorage.setItem("redial.callIn", callLang)
    localStorage.setItem("redial.name", name)
  }

  function refreshBoard() {
    if (!sessionId.current) return
    fetch(`/api/sessions/${sessionId.current}`)
      .then((response) => response.json())
      .then((payload) => {
        if (payload?.session) setBoard(payload.session)
      })
      .catch(() => undefined)
  }

  async function preview() {
    remember()
    setNotice("")
    const response = await fetch("/api/sample", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload()),
    })
    const body = await response.json()
    if (body.report_path) window.location.href = body.report_path
  }

  function payload() {
    return {
      caller_id: callerId,
      name,
      coach_lang: coachLang,
      call_lang: callLang,
      scenario: scenario || "other",
      topic,
      board_key: boardKey,
      secret,
      lookup,
    }
  }

  async function start() {
    remember()
    setNotice("")
    setPhase("connecting")
    setCaptions([])
    setBoard(null)
    setReportPath("")
    const audio = new AudioContext()
    await audio.resume()
    player.current = new PcmPlayer(audio)
    const response = await fetch("/api/voice/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload()),
    })
    const body = await response.json()
    if (!response.ok || !body.session_id) {
      setPhase("idle")
      setNotice(coach.needKey)
      return
    }
    sessionId.current = body.session_id
    token.current = body.session_token
    if (!body.voice_ready || !body.token) {
      setPhase("idle")
      setNotice(coach.needKey)
      return
    }
    if (lookup && topic.trim() && scenario !== "wuerstelstand") beginLookup(topic)
    connect(body, audio)
  }

  function connect(body: { token: string; ws_url: string; session_update: unknown; kickoff: string }, audio: AudioContext) {
    const ws = new WebSocket(body.ws_url, [`xai-client-secret.${body.token}`])
    socket.current = ws
    let started = false
    const resumeTimer = { id: 0 }
    const resume = () => {
      window.clearTimeout(resumeTimer.id)
      resumeTimer.id = window.setTimeout(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "response.create" }))
      }, 40)
    }
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "session.update", session: body.session_update }))
    }
    ws.onmessage = (message) => {
      const event = JSON.parse(String(message.data)) as Record<string, unknown>
      const type = String(event.type || "")
      if (type === "session.updated" && !started) {
        started = true
        setPhase("live")
        void armMic(audio, ws)
        void fetch(`/api/sessions/${sessionId.current}/live`, { method: "POST", headers: { "x-session-token": token.current } })
        ws.send(JSON.stringify({
          type: "conversation.item.create",
          item: { type: "message", role: "user", content: [{ type: "input_text", text: body.kickoff }] },
        }))
        ws.send(JSON.stringify({ type: "response.create" }))
        if (pendingFacts.current) {
          ws.send(JSON.stringify({
            type: "conversation.item.create",
            item: { type: "message", role: "user", content: [{ type: "input_text", text: pendingFacts.current }] },
          }))
          pendingFacts.current = ""
        }
      }
      if (type === "input_audio_buffer.speech_started") {
        player.current?.stop()
        setNotice(coach.listening)
      }
      if (type === "response.created") setNotice(coach.speaking)
      if (type === "response.output_audio.delta" || type === "response.audio.delta") {
        const chunk = typeof event.delta === "string" ? event.delta : typeof event.audio === "string" ? event.audio : ""
        if (chunk) player.current?.push(chunk)
      }
      if (type === "response.output_audio_transcript.delta" || type === "response.audio_transcript.delta") {
        partial.current += typeof event.delta === "string" ? event.delta : ""
        setCaptions((current) => upsertPartial(current, partial.current))
        shareLine("assistant", partial.current, true)
      }
      if (type === "response.output_audio_transcript.done" || type === "response.audio_transcript.done") {
        const text = typeof event.transcript === "string" ? event.transcript : partial.current
        partial.current = ""
        if (text) {
          setCaptions((current) => commitAgent(current, text))
          shareLine("assistant", text, false)
        }
        setNotice(coach.listening)
      }
      if (type === "conversation.item.input_audio_transcription.completed") {
        const text = typeof event.transcript === "string" ? event.transcript : ""
        if (text) {
          setCaptions((current) => [...current, { role: "you", text }])
          shareLine("user", text, false)
        }
      }
      if (type === "response.function_call_arguments.done") {
        void handleTool(ws, event, resume)
      }
      if (type === "error" && !started) {
        setNotice(coach.needKey)
        setPhase("live")
      }
    }
    ws.onerror = () => {
      if (!started) {
        setPhase("live")
        setNotice(coach.needKey)
      }
    }
    ws.onclose = () => {
      stopMic.current?.()
      stopMic.current = null
      socket.current = null
    }
  }

  function shareLine(role: "user" | "assistant", text: string, partialLine: boolean) {
    const send = () => {
      if (!sessionId.current || !token.current || !text.trim()) return
      void fetch("/api/caption", {
        method: "POST",
        headers: { "content-type": "application/json", "x-session-token": token.current },
        body: JSON.stringify({ session_id: sessionId.current, role, text }),
      })
    }
    if (!partialLine) {
      window.clearTimeout(captionTimer.current)
      send()
      return
    }
    window.clearTimeout(captionTimer.current)
    captionTimer.current = window.setTimeout(send, 400)
  }

  async function armMic(audio: AudioContext, ws: WebSocket) {
    try {
      stopMic.current = await startMic(audio, (chunk) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: chunk }))
        }
      })
    } catch {
      setNotice(coach.micBlocked)
    }
  }

  function beginLookup(topicText: string) {
    if (lookupSent.current || !sessionId.current || !token.current) return
    lookupSent.current = true
    setSearching(true)
    void fetch("/api/research_call", {
      method: "POST",
      headers: { "content-type": "application/json", "x-session-token": token.current },
      body: JSON.stringify({ session_id: sessionId.current, topic: topicText }),
    })
      .then((response) => response.json())
      .then((result) => {
        setSearching(false)
        refreshBoard()
        deliverFacts(result)
      })
      .catch(() => setSearching(false))
  }

  function deliverFacts(result: { ok?: boolean; facts?: string[]; what_to_have_ready?: string[] }) {
    if (!result?.ok) return
    const facts = [...(result.facts ?? []), ...(result.what_to_have_ready ?? [])].filter(Boolean).slice(0, 6)
    if (!facts.length) return
    const text = `Background note, not the caller. Office facts are ready. Use them from now on. Do not announce the search and do not stop to read them all. ${facts.join(" ")}`
    const ws = socket.current
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      pendingFacts.current = text
      return
    }
    ws.send(JSON.stringify({
      type: "conversation.item.create",
      item: { type: "message", role: "user", content: [{ type: "input_text", text }] },
    }))
  }

  async function handleTool(ws: WebSocket, event: Record<string, unknown>, resume: () => void) {
    const toolName = String(event.name || "")
    let args: Record<string, unknown> = {}
    try {
      args = JSON.parse(String(event.arguments || "{}")) as Record<string, unknown>
    } catch {
      args = {}
    }
    if (toolName === "research_call") {
      beginLookup(String(args.topic || topic))
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: "conversation.item.create",
          item: { type: "function_call_output", call_id: event.call_id, output: JSON.stringify({ ok: true, pending: true }) },
        }))
        resume()
      }
      return
    }
    const path =
      toolName === "save_scene"
        ? "/api/save_scene"
        : toolName === "finish_session"
          ? "/api/finish_session"
          : toolName === "research_call"
            ? "/api/research_call"
            : toolName === "make_plan"
              ? "/api/plan"
              : toolName === "choose_next"
                ? "/api/choose_next"
                : ""
    let result: unknown = { ok: false }
    if (path) {
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-session-token": token.current },
        body: JSON.stringify({ ...args, session_id: sessionId.current }),
      })
      result = await response.json()
      refreshBoard()
      if (toolName === "finish_session" && result && typeof result === "object" && "report_path" in result) {
        setReportPath(String((result as { report_path?: string }).report_path || ""))
      }
    }
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: "conversation.item.create",
        item: { type: "function_call_output", call_id: event.call_id, output: JSON.stringify(result) },
      }))
      resume()
    }
  }

  async function sendText() {
    const text = draft.trim()
    if (!text) return
    setDraft("")
    setCaptions((current) => [...current, { role: "you", text }])
    shareLine("user", text, false)
    const ws = socket.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: "conversation.item.create",
        item: { type: "message", role: "user", content: [{ type: "input_text", text }] },
      }))
      ws.send(JSON.stringify({ type: "response.create" }))
      return
    }
    if (!sessionId.current) {
      const opened = await fetch("/api/voice/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload()),
      })
      const body = await opened.json()
      sessionId.current = body.session_id || ""
      token.current = body.session_token || ""
      setPhase("live")
    }
    const response = await fetch("/api/turn", {
      method: "POST",
      headers: { "content-type": "application/json", "x-session-token": token.current },
      body: JSON.stringify({ session_id: sessionId.current, text }),
    })
    const body = await response.json()
    if (!body.ok) {
      setNotice(coach.needKey)
      return
    }
    if (body.reply) setCaptions((current) => [...current, { role: "agent", text: body.reply }])
    refreshBoard()
    if (body.report_path) {
      setReportPath(body.report_path)
      setPhase("done")
    }
  }

  async function hangUp() {
    setPhase("ending")
    stopMic.current?.()
    player.current?.stop()
    socket.current?.close()
    const response = await fetch("/api/finish_session", {
      method: "POST",
      headers: { "content-type": "application/json", "x-session-token": token.current },
      body: JSON.stringify({ session_id: sessionId.current }),
    })
    const body = await response.json()
    setReportPath(body.report_path || reportPath)
    setPhase("done")
  }

  return (
    <main className="shell" dir={coach.dir} lang={coach.id}>
      <div className="top">
        <Link className="brand" href="/">
          <span>Redial</span>
          <small>Wien</small>
        </Link>
        <span />
      </div>
      {phase === "idle" ? (
        <>
          <div className="hero">
            <h1>Redial</h1>
            <p className="lede">{coach.subtitle}</p>
            {welcome ? <p className="welcome">{welcome}</p> : null}
          </div>
          <div className="grid">
            <label className="field">
              <span>{coach.iSpeak}</span>
              <select value={coachLang} onChange={(event) => setCoachLang(event.target.value)} aria-label={coach.iSpeak}>
                {LANGUAGES.map((item) => <option key={item.id} value={item.id}>{item.native}</option>)}
              </select>
            </label>
            <label className="field">
              <span>{coach.callIn}</span>
              <select value={callLang} onChange={(event) => setCallLang(event.target.value)} aria-label={coach.callIn}>
                {LANGUAGES.map((item) => <option key={item.id} value={item.id}>{item.native}</option>)}
              </select>
            </label>
          </div>
          <label className="field">
            <span>{coach.yourName}</span>
            <input value={name} placeholder={coach.nameHint} onChange={(event) => setName(event.target.value)} />
          </label>
          <label className="field" style={{ marginTop: 16 }}>
            <span>{coach.about}</span>
            <input value={topic} onChange={(event) => setTopic(event.target.value)} placeholder={coach.aboutHint} />
          </label>
          <label className="toggle">
            <input type="checkbox" checked={lookup} onChange={(event) => setLookup(event.target.checked)} />
            <span>
              <b>{coach.lookup}</b>
              <em>{coach.lookupHint}</em>
            </span>
          </label>
          <div className="scenarios" style={{ marginTop: 16 }}>
            {SCENARIOS.filter((item) => item.id !== "other").map((item) => (
              <button key={item.id} className={scenario === item.id ? "scenario on" : "scenario"} onClick={() => setScenario(scenario === item.id ? "" : item.id)} type="button">
                <strong>{item.title}</strong>
                <em>{item.detail}</em>
              </button>
            ))}
          </div>
          <button className="primary" type="button" onClick={() => void start()}>{coach.start}</button>
          <button className="ghost" type="button" onClick={() => void preview()} style={{ marginTop: 10, width: "100%" }}>{coach.sample}</button>
          {notice ? <p className="warn">{notice}</p> : null}
        </>
      ) : (
        <section className="stage">
          <div className="status">
            <strong><VoiceMark live={notice === coach.speaking} />{notice || coach.connecting}</strong>
            {searching ? <span className="note">{coach.lookingUp}</span> : null}
            {phase !== "done" ? <button className="ghost" type="button" onClick={() => void hangUp()}>{coach.hangUp}</button> : null}
          </div>
          {board?.plan?.beats.length ? (
            <ol className="beats">
              {board.plan.beats.map((beat, index) => (
                <li key={`${beat.title}-${index}`} className={board.decision && index + 1 === board.decision.beat && board.decision.move !== "ready" ? "on" : ""}>
                  <b>{beat.title}</b>
                  {beat.goal ? <span>{beat.goal}</span> : null}
                </li>
              ))}
            </ol>
          ) : null}
          {board?.decision ? (
            <article className="decision">
              <div className="kicker">{board.decision.move === "ready" ? moveTitle(board.decision.move) : `Not yet · ${moveTitle(board.decision.move)}`}</div>
              {board.decision.line ? <div className="line" dir={call.dir} lang={call.id}>{board.decision.line}</div> : null}
              {board.decision.reason ? <p>{board.decision.reason}</p> : null}
            </article>
          ) : null}
          {board?.research?.facts?.length ? (
            <div className="facts">{board.research.facts.map((fact) => <p key={fact}>{fact}</p>)}</div>
          ) : null}
          <div className="captions">
            {captions.map((caption, index) => (
              <div className="line" key={`${caption.role}-${index}`} dir={caption.role === "agent" ? coach.dir : call.dir}>
                <b>{caption.role === "you" ? name || "You" : "Redial"}</b>
                {caption.text}
              </div>
            ))}
          </div>
          <div className="cards">
            {board?.scenes.flatMap((scene) => scene.mistakes).map((mistake, index) => (
              <article className="card" key={`${mistake.said}-${index}`}>
                <div className="said" dir={call.dir} lang={call.id}>{mistake.said}</div>
                <div className="correct" dir={call.dir} lang={call.id}>{mistake.correct}</div>
                {mistake.note ? <p dir={coach.dir}>{mistake.note}</p> : null}
              </article>
            ))}
          </div>
          {phase !== "done" ? (
            <form className="row" onSubmit={(event) => { event.preventDefault(); void sendText() }}>
              <input value={draft} placeholder={coach.typeHint} onChange={(event) => setDraft(event.target.value)} aria-label={coach.typeHint} />
              <button className="send" type="submit">{coach.send}</button>
            </form>
          ) : null}
          {reportPath ? <Link className="primary" href={reportPath} style={{ display: "block", textDecoration: "none" }}>{coach.sheetReady}</Link> : null}
          {phase === "ending" ? <p className="note">{coach.writing}</p> : null}
        </section>
      )}
      <p className="mode"><Link href="/watch">Watch on this screen</Link></p>
    </main>
  )
}

function upsertPartial(captions: Caption[], text: string): Caption[] {
  const next = captions.filter((caption) => caption.role !== "agent" || caption.text !== "…")
  return [...next.filter((caption, index) => !(caption.role === "agent" && index === next.length - 1 && caption.text.endsWith("…"))), { role: "agent", text: `${text}…` }]
}

function commitAgent(captions: Caption[], text: string): Caption[] {
  const withoutPartial = captions.filter((caption) => !caption.text.endsWith("…"))
  return [...withoutPartial, { role: "agent", text }]
}
