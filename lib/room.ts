export function roomKeyOk(value: string): boolean {
  return /^[\w-]{16,80}$/.test(value)
}

export function roomCodeOk(value: string): boolean {
  return /^\d{4}$/.test(value)
}

export function newRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000))
}

export function newBoardKey(): string {
  const bytes = new Uint8Array(18)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}
