import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Currency } from '../api/types'
import { flagSources } from '../lib/flags'

type CurrencySelectProps = {
  label: string
  currencies: Currency[]
  selected: Currency
  open: boolean
  disabled?: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (code: string) => void
}

export function CurrencySelect({
  label,
  currencies,
  selected,
  open,
  disabled,
  onOpenChange,
  onSelect,
}: CurrencySelectProps) {
  const listId = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  const normalizedQuery = query.trim().toLowerCase()
  const options = currencies.filter((currency) => {
    if (!normalizedQuery) return true
    return (
      currency.code.toLowerCase().includes(normalizedQuery) ||
      currency.name.toLowerCase().includes(normalizedQuery) ||
      (currency.nameEn ?? '').toLowerCase().includes(normalizedQuery)
    )
  })
  const activeOption = options[active]

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const frame = window.requestAnimationFrame(() => searchRef.current?.focus())
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChangeRef.current(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onOpenChangeRef.current(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    setActive(0)
  }, [query])

  useEffect(() => {
    if (!open) return
    const activeEl = listRef.current?.querySelector<HTMLElement>('.menu-option.is-active')
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  return (
    <div className="currency" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="currency-trigger"
        aria-label={`${label}: ${selected.name} (${selected.code})`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        title={selected.name}
        disabled={disabled}
        onClick={() => onOpenChange(!open)}
      >
        <span className="trigger-flag" key={`${selected.code}:${selected.flag ?? ''}`}>
          <Flag flag={selected.flag} code={selected.code} />
        </span>
        <span className="currency-code" dir="ltr" key={selected.code}>
          {selected.code}
        </span>
        <svg className="chevron" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>

      {open ? (
        <div className="menu">
          <div className="menu-search-wrap">
            <svg className="menu-search-icon" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" />
              <path d="M10.5 10.5L14 14" />
            </svg>
            <input
              ref={searchRef}
              className="menu-search"
              value={query}
              placeholder="جستجوی ارز"
              aria-label="جستجوی ارز"
              aria-controls={listId}
              aria-activedescendant={
                activeOption ? `${listId}-option-${activeOption.code}` : undefined
              }
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setActive((index) => Math.min(index + 1, Math.max(options.length - 1, 0)))
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setActive((index) => Math.max(index - 1, 0))
                } else if (event.key === 'Enter' && activeOption) {
                  event.preventDefault()
                  onSelect(activeOption.code)
                  onOpenChange(false)
                  triggerRef.current?.focus()
                }
              }}
            />
          </div>
          <ul className="menu-list" id={listId} role="listbox" aria-label={label} ref={listRef}>
            {options.length === 0 ? (
              <li className="menu-empty" role="presentation">
                ارزی پیدا نشد
              </li>
            ) : (
              options.map((currency, index) => {
                const isSelected = currency.code === selected.code
                const isActive = index === active
                const className = `menu-option${isActive ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}`
                return (
                  <li
                    key={currency.code}
                    id={`${listId}-option-${currency.code}`}
                    role="option"
                    aria-selected={isSelected}
                    className="menu-item"
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      className={className}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => {
                        onSelect(currency.code)
                        onOpenChange(false)
                        triggerRef.current?.focus()
                      }}
                    >
                      <Flag flag={currency.flag} code={currency.code} />
                      <span className="menu-name">{currency.name}</span>
                      <span className="menu-code" dir="ltr">
                        {currency.code}
                      </span>
                      {currency.proOnly ? <span className="menu-pro">پرو</span> : null}
                      {isSelected ? (
                        <svg className="menu-check" viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M3.5 8.5l3 3 6-6" />
                        </svg>
                      ) : null}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function Flag({ flag, code }: { flag?: string; code: string }) {
  const sources = useMemo(() => flagSources({ code, flag }), [flag, code])
  const [sourceIndex, setSourceIndex] = useState(0)
  const source = sources[sourceIndex]
  if (!source) {
    return (
      <span className="flag flag-fallback" aria-hidden="true">
        {code.slice(0, 1)}
      </span>
    )
  }
  return (
    <span className="flag flag-image" aria-hidden="true">
      <img
        src={source}
        alt=""
        width={22}
        height={16}
        loading="eager"
        decoding="async"
        draggable={false}
        onError={() => setSourceIndex((index) => index + 1)}
      />
    </span>
  )
}
