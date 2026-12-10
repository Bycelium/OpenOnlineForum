import type { ReactNode } from 'react'

const artwork = {
  agenda: <><path d="M4 6h16M4 12h16M4 18h16"/><path d="M4 4v4m0 2v4m0 2v4"/></>,
  arrow: <><path d="M5 12h14m-6-6 6 6-6 6"/></>,
  bookmark: <path d="M6 4h12v16l-6-4-6 4z"/>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  discussion: <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z"/>,
  external: <><path d="M13 5h6v6m0-6-9 9"/><path d="M10 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><ellipse cx="12" cy="12" rx="4" ry="9"/></>,
  location: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  search: <><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 4.5 4.5"/></>,
  settings: <><path d="M4 7h16M4 12h16M4 17h16"/><path d="M8 4v6m8-1v6m-6-1v6"/></>,
  user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1"/></>,
  warning: <><path d="M12 4 2.8 20h18.4L12 4Z"/><path d="M12 10v4m0 3h.01"/></>,
} satisfies Record<string, ReactNode>

export function Icon({ name, size = 18 }: { name: keyof typeof artwork; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {artwork[name]}
    </svg>
  )
}

export function ForumMark() {
  return (
    <svg width="25" height="25" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 2v28M2 16h28M6 6l20 20M26 6 6 26" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="16" cy="16" r="8" fill="none" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="16" cy="16" r="2" fill="currentColor" />
    </svg>
  )
}
