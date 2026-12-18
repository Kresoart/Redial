"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Logo from "../logo"

export default function JoinPage() {
  const router = useRouter()
  const [code, setCode] = useState("")

  return (
    <main className="phone">
      <Logo />
      <h1>Enter the room code</h1>
      <p className="sub">The code is on the screen in the room.</p>
      <form
        className="join"
        onSubmit={(event) => {
          event.preventDefault()
          const next = code.replace(/\D/g, "").slice(0, 4)
          if (next.length === 4) router.push(`/?k=${next}`)
        }}
      >
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          value={code}
          placeholder="4821"
          aria-label="Room code"
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 4))}
        />
        <button className="primary" type="submit">Join</button>
      </form>
    </main>
  )
}
