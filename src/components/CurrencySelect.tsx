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
  const searchRef = useRef<HTMLInputElement>(null)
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

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const frame = window.requestAnimationFrame(() => searchRef.current?.focus())
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChangeRef.current(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChangeRef.current(false)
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

  return (
    <div className="currency" ref={rootRef}>
      <button
        type="button"
        className="currency-trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => onOpenChange(!open)}
      >
        <Flag key={`${selected.code}:${selected.flag ?? ''}`} flag={selected.flag} code={selected.code} />
        <span className="currency-code" dir="ltr">
          {selected.code}
        </span>
        <svg className="chevron" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 6l4 4 4-4" />
        </svg>
      </button>

      {open ? (
        <div className="menu">
          <input
            ref={searchRef}
            className="menu-search"
            value={query}
            placeholder="جستجوی ارز"
            aria-label="جستجوی ارز"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActive((index) => Math.min(index + 1, Math.max(options.length - 1, 0)))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActive((index) => Math.max(index - 1, 0))
              } else if (event.key === 'Enter' && options[active]) {
                event.preventDefault()
                onSelect(options[active].code)
                onOpenChange(false)
              }
            }}
          />
          <ul className="menu-list" id={listId} role="listbox" aria-label={label}>
            {options.length === 0 ? (
              <li className="menu-empty">ارزی پیدا نشد</li>
            ) : (
              options.map((currency, index) => (
                <li key={currency.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={currency.code === selected.code}
                    className={index === active ? 'menu-option is-active' : 'menu-option'}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      onSelect(currency.code)
                      onOpenChange(false)
                    }}
                  >
                    <Flag
                      key={`${currency.code}:${currency.flag ?? ''}`}
                      flag={currency.flag}
                      code={currency.code}
                    />
                    <span className="menu-name">{currency.name}</span>
                    <span className="menu-code" dir="ltr">
                      {currency.code}
                    </span>
                    {currency.proOnly ? <span className="menu-pro">پرو</span> : null}
                  </button>
                </li>
              ))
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
        width={20}
        height={14}
        loading="lazy"
        onError={() => setSourceIndex((index) => index + 1)}
      />
    </span>
  )
}
