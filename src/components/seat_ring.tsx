// Eight seats around a table. One is always open.
export function SeatRing({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16.0" cy="5.5" r="3.1" />
      <circle cx="23.42" cy="8.58" r="3.1" className="seat-open" />
      <circle cx="26.5" cy="16.0" r="3.1" />
      <circle cx="23.42" cy="23.42" r="3.1" />
      <circle cx="16.0" cy="26.5" r="3.1" />
      <circle cx="8.58" cy="23.42" r="3.1" />
      <circle cx="5.5" cy="16.0" r="3.1" />
      <circle cx="8.58" cy="8.58" r="3.1" />
    </svg>
  )
}
