export class PcmPlayer {
  private next = 0
  private nodes: AudioBufferSourceNode[] = []
  private analyser: AnalyserNode
  private gain: GainNode
  private samples: Uint8Array<ArrayBuffer>

  constructor(private ctx: AudioContext) {
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 256
    this.samples = new Uint8Array(new ArrayBuffer(this.analyser.fftSize))
    this.gain = ctx.createGain()
    this.analyser.connect(this.gain)
    this.gain.connect(ctx.destination)
  }

  setVolume(value: number) {
    this.gain.gain.value = Math.max(0, Math.min(1, value))
  }

  level(): number {
    this.analyser.getByteTimeDomainData(this.samples)
    let sum = 0
    for (const value of this.samples) {
      const sample = (value - 128) / 128
      sum += sample * sample
    }
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 4)
  }

  push(base64: string) {
    const bytes = base64ToBytes(base64)
    if (bytes.length < 2) return
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2))
    const buffer = makeBuffer(this.ctx, pcm)
    const source = this.ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.analyser)
    const startAt = Math.max(this.ctx.currentTime + 0.05, this.next)
    source.start(startAt)
    this.next = startAt + buffer.duration
    this.nodes.push(source)
    source.onended = () => {
      this.nodes = this.nodes.filter((node) => node !== source)
    }
  }

  stop() {
    for (const node of this.nodes) {
      try {
        node.stop()
      } catch {
        // already stopped
      }
    }
    this.nodes = []
    this.next = 0
  }
}

export async function startMic(
  ctx: AudioContext,
  onChunk: (base64: string) => void,
  onLevel?: (level: number) => void,
): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  })
  const source = ctx.createMediaStreamSource(stream)
  const processor = ctx.createScriptProcessor(4096, 1, 1)
  const mute = ctx.createGain()
  mute.gain.value = 0
  processor.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0)
    let sum = 0
    for (const sample of input) sum += sample * sample
    onLevel?.(Math.min(1, Math.sqrt(sum / Math.max(1, input.length)) * 6))
    const samples = resample(input, ctx.sampleRate, 24000)
    onChunk(bytesToBase64(floatToPcm(samples)))
  }
  source.connect(processor)
  processor.connect(mute)
  mute.connect(ctx.destination)
  return () => {
    processor.disconnect()
    source.disconnect()
    mute.disconnect()
    for (const track of stream.getTracks()) track.stop()
  }
}

function makeBuffer(ctx: AudioContext, pcm: Int16Array): AudioBuffer {
  const floats = new Float32Array(pcm.length)
  for (let index = 0; index < pcm.length; index += 1) floats[index] = pcm[index] / 32768
  try {
    const buffer = ctx.createBuffer(1, floats.length, 24000)
    buffer.copyToChannel(floats, 0)
    return buffer
  } catch {
    const resampled = resample(floats, 24000, ctx.sampleRate)
    const buffer = ctx.createBuffer(1, resampled.length, ctx.sampleRate)
    buffer.copyToChannel(resampled, 0)
    return buffer
  }
}

function resample(input: Float32Array<ArrayBufferLike>, from: number, to: number): Float32Array<ArrayBuffer> {
  if (from === to || input.length === 0) {
    const copy = new Float32Array(input.length)
    copy.set(input)
    return copy
  }
  const ratio = from / to
  const length = Math.max(1, Math.round(input.length / ratio))
  const out = new Float32Array(length) as Float32Array<ArrayBuffer>
  for (let index = 0; index < length; index += 1) {
    const position = index * ratio
    const left = Math.floor(position)
    const right = Math.min(left + 1, input.length - 1)
    const mix = position - left
    out[index] = input[left] * (1 - mix) + input[right] * mix
  }
  return out
}

function floatToPcm(input: Float32Array): Uint8Array {
  const pcm = new Int16Array(input.length)
  for (let index = 0; index < input.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, input[index]))
    pcm[index] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
  }
  return new Uint8Array(pcm.buffer)
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ""
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  }
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}
