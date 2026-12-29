import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { Currency } from '../api/types'
import { formatAmountInput, formatMoney, sanitizeAmountInput } from '../lib/money'
import { CurrencySelect } from './CurrencySelect'

type AmountFieldProps = {
  label: string
  selectLabel: string
  value: string
  readOnly?: boolean
  pending?: boolean
  copyValue?: string
  currencies: Currency[]
  selected: Currency
  menuOpen: boolean
  onMenuToggle: () => void
  onMenuClose: () => void
  onAmountChange?: (value: string) => void
  onCurrencyChange: (code: string) => void
}

function isNumericChar(char: string) {
  return /[0-9۰-۹٠-٩.٫]/.test(char)
}

function countNumericBefore(text: string, position: number) {
  let count = 0
  for (let index = 0; index < position && index < text.length; index++) {
    if (isNumericChar(text[index]!)) count++
  }
  return count
}

function positionAfterNumeric(text: string, count: number) {
  if (count <= 0) return 0
  let seen = 0
  for (let index = 0; index < text.length; index++) {
    if (isNumericChar(text[index]!)) {
      seen++
      if (seen >= count) return index + 1
    }
  }
  return text.length
}

async function copyText(text: string) {
  const clipboard = navigator.clipboard
  if (clipboard?.writeText) {
    await clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

export function AmountField({
  label,
  selectLabel,
  value,
  readOnly,
  pending,
  copyValue,
  currencies,
  selected,
  menuOpen,
  onMenuToggle,
  onMenuClose,
  onAmountChange,
  onCurrencyChange,
}: AmountFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const outputRef = useRef<HTMLOutputElement>(null)
  const numberRef = useRef<HTMLSpanElement>(null)
  const copyTimerRef = useRef<number | null>(null)
  const [copiedValue, setCopiedValue] = useState<string | null>(null)

  const quoteSuffix = selected.code === 'IRT' ? 'تومان' : selected.code === 'IRR' ? 'ریال' : null
  const displayValue = formatAmountInput(value)
  const numericValue =
    readOnly && value !== '—' && value !== '' && Number.isFinite(Number(value))
      ? Number(value)
      : null
  const formattedOutput = numericValue != null ? formatMoney(numericValue, selected.code) : '—'
  const suffix = numericValue != null ? quoteSuffix : null
  const copied = copyValue != null && copiedValue === copyValue

  useEffect(
    () => () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
    },
    [],
  )

  useEffect(() => {
    if (!readOnly) return
    const output = outputRef.current
    const number = numberRef.current
    if (!output || !number) return

    let disposed = false
    let frame = 0
    const fit = () => {
      frame = 0
      if (disposed) return
      const baseSize = Number.parseFloat(window.getComputedStyle(output).fontSize)
      if (!Number.isFinite(baseSize) || baseSize <= 0) return
      number.style.fontSize = ''
      const naturalWidth = number.scrollWidth
      const available = number.clientWidth
      if (available <= 0 || naturalWidth <= available) return
      const fitted = Math.max(9, Math.floor(((baseSize * available) / naturalWidth) * 10) / 10)
      number.style.fontSize = `${fitted}px`
    }
    const schedule = () => {
      if (disposed || frame) return
      frame = window.requestAnimationFrame(fit)
    }
    schedule()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    observer?.observe(output)
    observer?.observe(number)
    document.fonts?.ready.then(schedule).catch(() => {})
    return () => {
      disposed = true
      if (frame) window.cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [formattedOutput, readOnly, suffix])

  useEffect(() => {
    if (readOnly) return
    const input = inputRef.current
    if (!input) return

    let disposed = false
    let frame = 0
    const fit = () => {
      frame = 0
      if (disposed) return
      input.style.fontSize = ''
      const baseSize = Number.parseFloat(window.getComputedStyle(input).fontSize)
      if (!Number.isFinite(baseSize) || baseSize <= 0) return
      const naturalWidth = input.scrollWidth
      const available = input.clientWidth
      if (available <= 0 || naturalWidth <= available) return
      const fitted = Math.max(10, Math.floor(((baseSize * available) / naturalWidth) * 10) / 10)
      input.style.fontSize = `${fitted}px`
    }
    const schedule = () => {
      if (disposed || frame) return
      frame = window.requestAnimationFrame(fit)
    }
    schedule()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    observer?.observe(input)
    document.fonts?.ready.then(schedule).catch(() => {})
    return () => {
      disposed = true
      if (frame) window.cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [displayValue, readOnly])

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value
    const caret = event.target.selectionStart ?? raw.length
    const numericBefore = countNumericBefore(raw, caret)
    const sanitized = sanitizeAmountInput(raw)
    onAmountChange?.(sanitized)
    window.requestAnimationFrame(() => {
      const input = inputRef.current
      if (!input) return
      const position = positionAfterNumeric(input.value, numericBefore)
      input.setSelectionRange(position, position)
    })
  }

  const handleCopy = async () => {
    if (!copyValue) return
    try {
      await copyText(copyValue)
      setCopiedValue(copyValue)
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setCopiedValue(null), 1600)
    } catch {
      setCopiedValue(null)
    }
  }

  return (
    <div className={`field${readOnly ? ' is-readonly' : ''}${pending ? ' is-pending' : ''}`}>
      <div className="field-main">
        <div className="field-head">
          <span className="field-kicker">{label}</span>
          {readOnly && copyValue ? (
            <button
              type="button"
              className={copied ? 'copy-button is-copied' : 'copy-button'}
              onClick={handleCopy}
              aria-label="کپی مقدار تبدیل‌شده"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              <span aria-hidden="true">{copied ? 'کپی شد' : 'کپی'}</span>
              <span className="sr-only" aria-live="polite">
                {copied ? 'کپی شد' : ''}
              </span>
            </button>
          ) : null}
        </div>
        {readOnly ? (
          <output
            ref={outputRef}
            className="amount-output"
            dir="ltr"
            aria-live="polite"
            aria-label={label}
            aria-busy={pending}
          >
            <span
              ref={numberRef}
              key={formattedOutput}
              className="amount-number"
              title={formattedOutput}
            >
              {formattedOutput}
            </span>
            {suffix ? (
              <>
                {' '}
                <span className="amount-suffix" dir="rtl">
                  {suffix}
                </span>
              </>
            ) : null}
          </output>
        ) : (
          <input
            ref={inputRef}
            className="amount-input"
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={displayValue}
            placeholder="۰"
            aria-label={label}
            onChange={handleChange}
          />
        )}
      </div>
      <CurrencySelect
        label={selectLabel}
        currencies={currencies}
        selected={selected}
        open={menuOpen}
        disabled={currencies.length === 0}
        onOpenChange={(open) => (open ? onMenuToggle() : onMenuClose())}
        onSelect={onCurrencyChange}
      />
    </div>
  )
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="5.5" y="5.5" width="7" height="7" rx="1.5" />
      <path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-6" />
    </svg>
  )
}
