"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { PcmPlayer, startMic } from "./audio"
import Logo from "./logo"
import Waveform, { type WaveMode } from "./wave"
import { language, withName } from "@/lib/languages"
import { splitCaption } from "@/lib/lines"
import { roomKeyOk } from "@/lib/room"
import type { PublicSession } from "@/lib/types"

const MENU = [
  ["en", "English"],
  ["de", "Deutsch"],
  ["es", "Español"],
  ["fr", "Français"],
  ["it", "Italiano"],
  ["pt", "Português"],
  ["tr", "Türkçe"],
  ["pl", "Polski"],
  ["uk", "Українська"],
  ["hr", "BCS"],
  ["ar", "العربية"],
  ["zh", "中文"],
] as const

const CHIPS = [
  ["Broken heating", "My heating is broken and I need the Hausverwaltung to send someone.", "hausverwaltung"],
  ["Registering my address", "I need to register my address at the Magistrat.", "magistrat"],
  ["Booking a table", "I want to book a table.", "other"],
] as const

type Phase = "idle" | "connecting" | "live" | "ending" | "done"
type Caption = { role: "you" | "agent"; text: string; gloss?: string }

export default function Rehearsal() {
  const [callerId, setCallerId] = useState("")
  const [name, setName] = useState("")
  const [coachLang, setCoachLang] = useState("en")
  const [callLang, setCallLang] = useState("de")
  const [scenario, setScenario] = useState("")
  const [topic, setTopic] = useState("")
  const [lookup, setLookup] = useState(false)
  const [voice, setVoice] = useState<"female" | "male">("female")
  const [welcome, setWelcome] = useState("")
  const [phase, setPhase] = useState<Phase>("idle")
  const [notice, setNotice] = useState("")
  const [captions, setCaptions] = useState<Caption[]>([])
  const [board, setBoard] = useState<PublicSession | null>(null)
  const [searching, setSearching] = useState(false)
  const [boardKey, setBoardKey] = useState("")
  const [secret, setSecret] = useState("")
  const [details, setDetails] = useState(false)
  const [paused, setPaused] = useState(false)
  const [menu, setMenu] = useState(false)
  const [showGloss, setShowGloss] = useState(true)
  const [elapsed, setElapsed] = useState(0)
  const [level, setLevel] = useState(0)
  const socket = useRef<WebSocket | null>(null)
  const stopMic = useRef<(() => void) | null>(null)
  const player = useRef<PcmPlayer | null>(null)
  const token = useRef("")
  const sessionId = useRef("")
  const partial = useRef("")
  const captionTimer = useRef(0)
  const lookupSent = useRef(false)
  const pendingFacts = useRef("")
  const pausedRef = useRef(false)
  const playAudio = useRef(true)
  const spokeThisResponse = useRef(false)
  const micLevel = useRef(0)
  const logRef = useRef<HTMLDivElement>(null)

  const coach = language(coachLang, "en")
  const call = language(callLang, "en")

  useEffect(() => {
    let active = true
    const storedCaller = localStorage.getItem("redial.caller") || localStorage.getItem("generalprobe.caller") || crypto.randomUUID()
    localStorage.setItem("redial.caller", storedCaller)
    const joined = new URLSearchParams(window.location.search).get("k") ?? ""
    const savedBoard = localStorage.getItem("redial.board") || ""
    const storedBoard = roomKeyOk(joined) ? joined : roomKeyOk(savedBoard) ? savedBoard : ""
    if (storedBoard) localStorage.setItem("redial.board", storedBoard)
    const storedSecret = localStorage.getItem("redial.secret") || crypto.randomUUID()
    localStorage.setItem("redial.secret", storedSecret)
    const storedCoach = localStorage.getItem("redial.coach") || localStorage.getItem("generalprobe.coach")
    const storedCall = localStorage.getItem("redial.callIn")
    const storedVoice = localStorage.getItem("redial.voice")
    const storedName = localStorage.getItem("redial.name") || localStorage.getItem("generalprobe.name") || ""

    fetch(`/api/learner?caller_id=${encodeURIComponent(storedCaller)}`, { headers: { "x-learner-secret": storedSecret } })
      .then((response) => response.json())
      .then((payload) => {
        if (!active) return
        setCallerId(storedCaller)
        setBoardKey(storedBoard)
        setSecret(storedSecret)
        if (storedCoach) setCoachLang(storedCoach)
        else if (payload?.seen_before && payload.coach_lang) setCoachLang(payload.coach_lang)
        if (storedCall) setCallLang(storedCall)
        if (storedVoice === "male" || storedVoice === "female") setVoice(storedVoice)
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
        if (storedVoice === "male" || storedVoice === "female") setVoice(storedVoice)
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

  useEffect(() => {
    const locked = phase === "connecting" || phase === "live" || phase === "ending"
    document.documentElement.classList.toggle("call-lock", locked)
    document.body.classList.toggle("call-lock", locked)
    return () => {
      document.documentElement.classList.remove("call-lock")
      document.body.classList.remove("call-lock")
    }
  }, [phase])

  useEffect(() => {
    if (phase !== "live" || paused) return
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [phase, paused])

  useEffect(() => {
    if (phase !== "live") return
    const timer = window.setInterval(() => {
      const spoken = notice === coach.speaking ? player.current?.level() ?? 0 : micLevel.current
      setLevel(spoken)
    }, 80)
    return () => window.clearInterval(timer)
  }, [phase, notice, coach.speaking])

  useEffect(() => {
    const log = logRef.current
    if (!log) return
    log.scrollTo({ top: log.scrollHeight, behavior: "smooth" })
  }, [captions, phase])

  function remember() {
    localStorage.setItem("redial.coach", coachLang)
    localStorage.setItem("redial.callIn", callLang)
    localStorage.setItem("redial.voice", voice)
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
      voice,
    }
  }

  async function start() {
    remember()
    setNotice("")
    setPhase("connecting")
    setPaused(false)
    setMenu(false)
    setElapsed(0)
    pausedRef.current = false
    playAudio.current = true
    setCaptions([])
    setBoard(null)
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
      if (type === "input_audio_buffer.speech_started" && !pausedRef.current) {
        player.current?.stop()
        setNotice(coach.listening)
      }
      if (type === "response.created") {
        spokeThisResponse.current = false
        if (playAudio.current) setNotice(coach.speaking)
      }
      if (type === "response.output_audio.delta" || type === "response.audio.delta") {
        if (!playAudio.current) return
        const chunk = typeof event.delta === "string" ? event.delta : typeof event.audio === "string" ? event.audio : ""
        if (chunk) player.current?.push(chunk)
      }
      if (type === "response.output_audio_transcript.delta" || type === "response.audio_transcript.delta") {
        spokeThisResponse.current = true
        partial.current += typeof event.delta === "string" ? event.delta : ""
        setCaptions((current) => upsertPartial(current, partial.current))
        shareLine("assistant", partial.current, true)
      }
      if (type === "response.output_audio_transcript.done" || type === "response.audio_transcript.done") {
        const text = typeof event.transcript === "string" ? event.transcript : partial.current
        partial.current = ""
        if (text) {
          spokeThisResponse.current = true
          setCaptions((current) => commitAgent(current, text))
          shareLine("assistant", text, false)
          void glossLine(text)
        }
        if (playAudio.current) setNotice(coach.listening)
      }
      if (type === "conversation.item.input_audio_transcription.completed") {
        const text = typeof event.transcript === "string" ? event.transcript : ""
        if (text) {
          setCaptions((current) => addSpoken(current, text))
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

  function shareLine(role: "user" | "assistant", text: string, partialLine: boolean, gloss = "") {
    const send = () => {
      if (!sessionId.current || !token.current || !text.trim()) return
      void fetch("/api/caption", {
        method: "POST",
        headers: { "content-type": "application/json", "x-session-token": token.current },
        body: JSON.stringify({ session_id: sessionId.current, role, text, gloss }),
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

  async function glossLine(text: string) {
    if (coachLang === callLang || !sessionId.current || !token.current) return
    const response = await fetch("/api/translate", {
      method: "POST",
      headers: { "content-type": "application/json", "x-session-token": token.current },
      body: JSON.stringify({ session_id: sessionId.current, text }),
    })
    const body = await response.json()
    const gloss = typeof body.gloss === "string" ? body.gloss.trim() : ""
    if (!gloss) return
    setCaptions((current) => {
      const next = [...current]
      for (let index = next.length - 1; index >= 0; index -= 1) {
        if (next[index].role === "agent" && next[index].text.replace(/…$/, "") === text) {
          next[index] = { ...next[index], gloss }
          break
        }
      }
      return next
    })
    shareLine("assistant", text, false, gloss)
  }

  async function armMic(audio: AudioContext, ws: WebSocket) {
    try {
      stopMic.current = await startMic(audio, (chunk) => {
        if (pausedRef.current) return
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: chunk }))
        }
      }, (value) => {
        if (!pausedRef.current) micLevel.current = value
      })
    } catch {
      setNotice(coach.micBlocked)
    }
  }

  function holdLine(next: boolean) {
    const ws = socket.current
    pausedRef.current = next
    playAudio.current = !next
    setPaused(next)
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    if (next) {
      player.current?.stop()
      ws.send(JSON.stringify({ type: "input_audio_buffer.clear" }))
      ws.send(JSON.stringify({ type: "response.cancel" }))
      ws.send(JSON.stringify({ type: "session.update", session: { turn_detection: null } }))
      return
    }
    ws.send(JSON.stringify({
      type: "session.update",
      session: { turn_detection: { type: "server_vad", threshold: 0.5, prefix_padding_ms: 300, silence_duration_ms: 1400 } },
    }))
  }

  function ask(text: string) {
    const ws = socket.current
    if (!ws || ws.readyState !== WebSocket.OPEN) return
    playAudio.current = true
    ws.send(JSON.stringify({
      type: "conversation.item.create",
      item: { type: "message", role: "user", content: [{ type: "input_text", text }] },
    }))
    ws.send(JSON.stringify({ type: "response.create" }))
    setMenu(false)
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
    }
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: "conversation.item.create",
        item: { type: "function_call_output", call_id: event.call_id, output: JSON.stringify(result) },
      }))
      if (toolName === "make_plan") {
        await new Promise((resolve) => window.setTimeout(resolve, 300))
        if (spokeThisResponse.current) return
      }
      resume()
    }
  }

  async function hangUp() {
    const endingId = sessionId.current
    const endingToken = token.current
    stopMic.current?.()
    player.current?.stop()
    socket.current?.close()
    setPhase("idle")
    setPaused(false)
    setMenu(false)
    setCaptions([])
    setNotice("")
    if (!endingId || !endingToken) return
    void fetch("/api/finish_session", {
      method: "POST",
      headers: { "content-type": "application/json", "x-session-token": endingToken },
      body: JSON.stringify({ session_id: endingId, ended: true }),
    })
  }

  const clock = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`
  const mistake = board?.scenes.flatMap((scene) => scene.mistakes).at(-1)
  const mode: WaveMode = paused ? "paused" : notice === coach.speaking ? "speaking" : phase === "connecting" ? "thinking" : "listening"
  const title = shortTitle(topic)

  return phase === "idle" ? (
    <main className="phone" dir={coach.dir} lang={coach.id}>
      <Logo />
      <div>
        <h1>Rehearse the call before you make it.</h1>
        <p className="sub">An AI plays the other side of the call and coaches you in your own language.</p>
        {welcome ? <p className="sub">{welcome}</p> : null}
      </div>
      <div className="card langs">
        <label>
          <span>I speak</span>
          <select value={coachLang} aria-label="I speak" onChange={(event) => setCoachLang(event.target.value)}>
            {MENU.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <hr />
        <label>
          <span>The call is in</span>
          <select value={callLang} aria-label="The call is in" onChange={(event) => setCallLang(event.target.value)}>
            {MENU.map(([id, label]) => <option key={`call-${id}`} value={id}>{label}</option>)}
          </select>
        </label>
        <button className="swap" type="button" aria-label="Swap languages" onClick={() => { setCoachLang(callLang); setCallLang(coachLang) }}>⇅</button>
      </div>
      {details ? (
        <div className="card detail-card">
          <header>
            <b>About the call</b>
            <button type="button" aria-label="Close" onClick={() => { setDetails(false); setTopic(""); setScenario("") }}>×</button>
          </header>
          <textarea value={topic} placeholder="e.g. My heating is broken and I need the Hausverwaltung to send someone." onChange={(event) => setTopic(event.target.value)} />
          <div className="chips">
            {CHIPS.map(([label, text, scene]) => (
              <button key={label} type="button" onClick={() => { setTopic(text); setScenario(scene) }}>{label}</button>
            ))}
          </div>
        </div>
      ) : (
        <button className="details" type="button" onClick={() => setDetails(true)}>+ Add details about the call</button>
      )}
      <div className="card voice-pick" role="group" aria-label="Voice">
        <span>Voice</span>
        <div className="voice-options">
          <button type="button" className={voice === "female" ? "on" : ""} aria-pressed={voice === "female"} onClick={() => setVoice("female")}>Female</button>
          <button type="button" className={voice === "male" ? "on" : ""} aria-pressed={voice === "male"} onClick={() => setVoice("male")}>Male</button>
        </div>
      </div>
      <div className="card research">
        <div>
          <b>Research before the call</b>
          <span>Looks up documents, opening hours and who to ask.</span>
        </div>
        <label className="switch">
          <input type="checkbox" checked={lookup} onChange={(event) => setLookup(event.target.checked)} aria-label="Research before the call" />
          <i />
        </label>
      </div>
      <div className="grow" />
      <button className="primary" type="button" onClick={() => void start()}>
        <PhoneIcon /> Start the call
      </button>
      {notice ? <p className="warn">{notice}</p> : null}
      <Link className="quiet" href="/watch">Presenting? Open stage view</Link>
    </main>
  ) : (
    <main className="call" dir={coach.dir} lang={coach.id}>
      <h2>{title}</h2>
      <Waveform mode={mode} level={level} tall />
      <p className="timer">{clock}</p>
      {notice === coach.micBlocked ? <p className="warn">{notice}</p> : null}
      {searching ? <p className="sub">Looking up the office pages.</p> : null}
      <div className="transcript" ref={logRef}>
        {captions.map((caption, index) => {
          const heard = caption.gloss ? { line: caption.text.replace(/…$/, ""), gloss: caption.gloss } : splitCaption(caption.text)
          return (
            <article className={caption.role === "you" ? "line you" : "line"} key={`${caption.role}-${index}`}>
              <span className="who">{caption.role === "you" ? "You" : title}</span>
              <strong dir={caption.role === "you" ? coach.dir : call.dir}>{heard.line}</strong>
              {showGloss && caption.role === "agent" && heard.gloss ? <span className="gloss" dir={coach.dir}>{heard.gloss}</span> : null}
            </article>
          )
        })}
      </div>
      {mistake?.correct ? (
        <article className="tip" dir={call.dir} lang={call.id}>
          Use <b>„{mistake.correct}“</b>
          {mistake.said ? <>, not <s>„{mistake.said}“</s></> : null}
        </article>
      ) : null}
      <div className="controls">
        <button className="round" type="button" aria-label="Pause" onClick={() => { holdLine(true); setMenu(true) }}>
          <PauseIcon />
        </button>
        <button className="hang" type="button" aria-label="Hang up" onClick={() => void hangUp()}>
          <HangIcon />
        </button>
        <button className={showGloss ? "round on" : "round"} type="button" aria-label="Translation" aria-pressed={showGloss} onClick={() => setShowGloss((value) => !value)}>
          <CaptionIcon />
        </button>
      </div>
      {menu ? (
        <div className="sheet-dim" onClick={() => setMenu(false)}>
          <div className="pause-sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Paused">
            <div className="handle" />
            <header>
              <h3>Paused</h3>
              <span>{clock}</span>
            </header>
            <div className="stack">
              <button className="primary" type="button" onClick={() => { holdLine(false); setMenu(false) }}>Resume</button>
              <button className="row" type="button" onClick={() => ask("Repeat your last line in the call language only. Do not add anything else.")}>Hear that again</button>
              <button className="row" type="button" onClick={() => ask("Start the current scene over from the first line. Stay in the call language.")}>Start the scene over</button>
              <button className="row" type="button" onClick={() => ask(`Explain the last line in ${coach.name}, in one or two sentences, then wait.`)}>Explain in {coach.name}</button>
              <button className="end" type="button" onClick={() => void hangUp()}>End the call</button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  )
}

function PhoneIcon({ large = false }: { large?: boolean }) {
  const size = large ? 28 : 18
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 3h3l1.5 4-2 1.2a12 12 0 0 0 6.3 6.3L17 12.5 21 14v3a2 2 0 0 1-2.2 2A17 17 0 0 1 3 5.2 2 2 0 0 1 5 3h2Z" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

function HangIcon() {
  return (
    <svg className="hang-icon" width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 3h3l1.5 4-2 1.2a12 12 0 0 0 6.3 6.3L17 12.5 21 14v3a2 2 0 0 1-2.2 2A17 17 0 0 1 3 5.2 2 2 0 0 1 5 3h2Z" fill="currentColor" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" />
      <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" />
    </svg>
  )
}

function CaptionIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M7 12h6M7 15h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function shortTitle(topic: string): string {
  const text = topic.trim()
  if (!text) return "The call"
  const first = text.split(/[.!?]/)[0].trim()
  if (first.length <= 28) return first
  return first.slice(0, 28).replace(/\s+\S*$/, "")
}

function upsertPartial(captions: Caption[], text: string): Caption[] {
  const next = captions.filter((caption) => caption.role !== "agent" || caption.text !== "…")
  return [...next.filter((caption, index) => !(caption.role === "agent" && index === next.length - 1 && caption.text.endsWith("…"))), { role: "agent", text: `${text}…` }]
}

function commitAgent(captions: Caption[], text: string): Caption[] {
  const withoutPartial = captions.filter((caption) => !caption.text.endsWith("…"))
  return [...withoutPartial, { role: "agent", text }]
}

function addSpoken(captions: Caption[], text: string): Caption[] {
  const line = text.trim()
  if (!line) return captions
  const last = captions[captions.length - 1]
  if (last?.role !== "you") return [...captions, { role: "you", text: line }]
  if (last.text === line || last.text.endsWith(line)) return captions
  return [...captions.slice(0, -1), { ...last, text: `${last.text} ${line}` }]
}
