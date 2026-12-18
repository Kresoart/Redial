export default function VoiceMark({ live }: { live: boolean }) {
  return (
    <div className={live ? "voice live" : "voice"} aria-hidden="true">
      <span className="orb" />
      <span className="wave">
        {[0, 1, 2, 3, 4].map((bar) => (
          <i key={bar} style={{ animationDelay: `${bar * 0.12}s` }} />
        ))}
      </span>
    </div>
  )
}
