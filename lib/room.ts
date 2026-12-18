export function roomKeyOk(value: string): boolean {
  return /^\d{4}$/.test(value) || /^[\w-]{16,80}$/.test(value)
}

export function newRoomCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000))
}
