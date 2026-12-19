import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Icon } from '../shared/icon'
import { matchingTimeZones, timeZones } from './resolve_time_zone'
import './choose_time_zone.css'

export function TimeZonePicker({ zone, deviceZone, onChange }: {
  zone: string
  deviceZone: string
  onChange: (zone: string) => void
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const choices = useMemo(() => [...new Set([...timeZones, deviceZone, zone])], [deviceZone, zone])
  const matches = useMemo(() => matchingTimeZones(query, choices), [query, choices])

  useEffect(() => {
    if (!open) return

    function clickOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }

    document.addEventListener('pointerdown', clickOutside)
    return () => document.removeEventListener('pointerdown', clickOutside)
  }, [open])

  useLayoutEffect(() => {
    const panel = popover.current
    const anchor = trigger.current
    if (!open || !panel || !anchor) return

    function place() {
      if (!panel || !anchor) return
      const viewport = document.documentElement
      const bounds = anchor.getBoundingClientRect()
      const top = bounds.bottom + panel.offsetHeight + 12 <= viewport.clientHeight
        ? bounds.bottom + 6 : Math.max(12, bounds.top - panel.offsetHeight - 6)
      const right = Math.max(12, Math.min(viewport.clientWidth - bounds.right, viewport.clientWidth - panel.offsetWidth - 12))
      panel.style.setProperty('--time-zone-top', `${top}px`)
      panel.style.setProperty('--time-zone-right', `${right}px`)
    }

    panel.showPopover()
    place()
    input.current?.focus()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place)
    return () => {
      panel.hidePopover()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place)
    }
  }, [open])

  useLayoutEffect(() => {
    const element = list.current
    const option = element?.children[active]
    if (!element || !(option instanceof HTMLElement)) return
    const top = option.offsetTop
    if (top < element.scrollTop) element.scrollTop = top
    if (top + option.offsetHeight > element.scrollTop + element.clientHeight) {
      element.scrollTop = top + option.offsetHeight - element.clientHeight
    }
  }, [active, matches, open])

  function toggle() {
    if (open) {
      dismiss()
      return
    }
    setQuery('')
    setActive(Math.max(0, choices.indexOf(zone)))
    setOpen(true)
  }

  function dismiss() {
    setOpen(false)
    trigger.current?.focus()
  }

  function select(next: string) {
    onChange(next)
    dismiss()
  }

  function move(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && matches[active]) {
      event.preventDefault()
      select(matches[active])
    }
    if (!matches.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
    event.preventDefault()
    const direction = event.key === 'ArrowDown' ? 1 : -1
    setActive(index => (index + direction + matches.length) % matches.length)
  }

  return (
    <div className="time-zone-picker" ref={root}
      onBlur={event => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={event => {
        if (open && event.key === 'Escape') {
          event.stopPropagation()
          event.preventDefault()
          dismiss()
        }
      }}>
      <span id={`${id}-label`} className="time-zone-picker-label">Time zone</span>
      <button type="button" className="forum-button time-zone-picker-trigger" ref={trigger} onClick={toggle}
        aria-labelledby={`${id}-label ${id}-value`} aria-expanded={open} aria-controls={open ? `${id}-picker` : undefined}>
        <span id={`${id}-value`}>{zone}</span>
        <span className="time-zone-picker-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div popover="manual" className="time-zone-picker-popover" id={`${id}-picker`} ref={popover}>
          <label htmlFor={`${id}-search`} className="forum-sr-only">Search time zones</label>
          <input id={`${id}-search`} type="search" ref={input} role="combobox" value={query}
            placeholder="Search city or time zone" autoComplete="off" spellCheck={false} aria-expanded="true"
            aria-controls={`${id}-list`} aria-activedescendant={matches[active] ? `${id}-option-${active}` : undefined}
            aria-autocomplete="list" onKeyDown={move}
            onChange={event => { setQuery(event.currentTarget.value); setActive(0) }} />
          <div className="time-zone-picker-shortcuts" aria-label="Time zone shortcuts" role="group">
            <button className="forum-button" type="button" onClick={() => select('system')} title={deviceZone}>My time</button>
            <button className="forum-button" type="button" onClick={() => select('UTC')}>UTC</button>
          </div>
          <ul className="time-zone-picker-options" id={`${id}-list`} role="listbox" ref={list} aria-labelledby={`${id}-label`}>
            {matches.map((option, index) => (
              <li key={option} id={`${id}-option-${index}`} role="option" aria-selected={option === zone}
                data-active={index === active || undefined} onClick={() => select(option)}>
                {option}
                {option === zone && <Icon name="check" size={15} />}
              </li>
            ))}
          </ul>
          {!matches.length && <p className="time-zone-picker-empty" role="status">No matching time zones.</p>}
        </div>
      )}
    </div>
  )
}
