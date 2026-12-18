"use client"

import { useEffect, useRef } from "react"

export type WaveMode = "speaking" | "listening" | "thinking" | "paused"

export default function Waveform({ mode, level, tall = false }: { mode: WaveMode; level: number; tall?: boolean }) {
  const svg = useRef<SVGSVGElement>(null)
  const amp = useRef(0)
  const clock = useRef(0)
  const loud = useRef(level)

  useEffect(() => {
    loud.current = level
  }, [level])

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let frame = 0
    const draw = () => {
      const target = mode === "paused" ? 0 : mode === "thinking" ? 0.14 : mode === "listening" ? 0.5 : 0.62 + Math.min(1, loud.current) * 0.38
      amp.current += (target - amp.current) * (reduce ? 1 : 0.08)
      clock.current += reduce ? 0 : mode === "thinking" ? 0.012 : 0.028
      const paths = svg.current?.querySelectorAll("path")
      paths?.forEach((path, index) => {
        const k = (index - 4) / 4
        path.setAttribute("d", strand(k, clock.current, amp.current))
      })
      if (!reduce) frame = window.requestAnimationFrame(draw)
    }
    draw()
    return () => window.cancelAnimationFrame(frame)
  }, [mode])

  return (
    <svg ref={svg} className={tall ? "wave tall" : "wave"} viewBox="0 0 288 233" aria-hidden="true">
      <defs>
        <linearGradient id="wave-stroke" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#2B6BFF" stopOpacity="0.3" />
          <stop offset="0.18" stopColor="#2B6BFF" />
          <stop offset="0.55" stopColor="#6611DD" />
          <stop offset="0.82" stopColor="#B44CFF" />
          <stop offset="1" stopColor="#B44CFF" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      {Array.from({ length: 9 }, (_, index) => {
        const k = (index - 4) / 4
        return (
          <path
            key={index}
            fill="none"
            stroke="url(#wave-stroke)"
            strokeWidth={index === 4 ? 2.4 : 1.2}
            strokeLinecap="round"
            opacity={1 - 0.68 * Math.abs(k)}
          />
        )
      })}
    </svg>
  )
}

function strand(k: number, t: number, amplitude: number): string {
  const width = 288
  const height = 233
  const mid = height / 2
  let path = ""
  for (let step = 0; step <= 48; step += 1) {
    const x = step / 48
    const env = Math.sin(Math.PI * x) ** 2.4
    const y = mid + amplitude * height * 0.44 * (1 - 0.5 * Math.abs(k)) * env * (
      0.62 * Math.sin(2 * Math.PI * (2.1 + 0.08 * k) * x + 2.2 * t + 0.95 * k)
      + 0.38 * Math.sin(2 * Math.PI * 3.4 * x - 1.4 * t + 1.6 * k)
    )
    path += `${step === 0 ? "M" : "L"}${x * width},${y} `
  }
  return path
}
