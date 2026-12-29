const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const INTEGER_QUOTES = new Set(['IRT', 'IRR'])

export type ParsedAmount =
  | { state: 'empty' }
  | { state: 'invalid' }
  | { state: 'ok'; value: number }

type NumberFormatOptions = {
  maximumFractionDigits?: number
  minimumFractionDigits?: number
  maximumSignificantDigits?: number
}

export function normalizeDigits(input: string) {
  return input
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[٬،,\s]/g, '')
    .replace(/٫/g, '.')
}

export function toPersianDigits(value: string) {
  return value.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]!)
}

export function formatPersianNumber(value: number, options: NumberFormatOptions = {}) {
  if (!Number.isFinite(value)) return '—'
  const formatter = new Intl.NumberFormat('en-US', {
    useGrouping: true,
    ...options,
  })
  return toPersianDigits(formatter.format(value))
}

export function sanitizeAmountInput(input: string) {
  const normalized = normalizeDigits(input).replace(/[^\d.]/g, '')
  const dot = normalized.indexOf('.')
  const whole = (dot === -1 ? normalized : normalized.slice(0, dot)).replace(/^0+(?=\d)/, '')
  if (dot === -1) return whole
  const fraction = normalized
    .slice(dot + 1)
    .replace(/\./g, '')
    .slice(0, 6)
  return `${whole || '0'}.${fraction}`
}

export function formatAmountInput(value: string) {
  if (value === '' || value === '—') return value
  const normalized = normalizeDigits(value)
  const [wholeRaw = '', fraction] = normalized.split('.')
  const whole = (wholeRaw || '0').replace(/^0+(?=\d)/, '')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const localized = toPersianDigits(grouped)
  if (normalized.includes('.')) {
    return `${localized}.${toPersianDigits(fraction ?? '')}`
  }
  return localized
}

export function parseAmount(input: string): ParsedAmount {
  const raw = normalizeDigits(input).trim()
  if (raw === '' || raw === '.') return { state: 'empty' }
  if (!/^\d+(\.\d*)?$/.test(raw)) return { state: 'invalid' }
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000_000_000) {
    return { state: 'invalid' }
  }
  return { state: 'ok', value }
}

export function formatMoney(value: number, code: string) {
  if (INTEGER_QUOTES.has(code)) {
    return formatPersianNumber(value, { maximumFractionDigits: 0 })
  }
  if (value > 0 && value < 1) {
    return formatPersianNumber(value, { maximumSignificantDigits: 5 })
  }
  return formatPersianNumber(value, { maximumFractionDigits: 4 })
}

export function formatRate(value: number, quote: string) {
  if (INTEGER_QUOTES.has(quote)) {
    return formatPersianNumber(value, {
      maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
    })
  }
  if (value > 0 && value < 1) {
    return formatPersianNumber(value, { maximumSignificantDigits: 5 })
  }
  return formatPersianNumber(value, { maximumFractionDigits: 4 })
}

export function formatUpdated(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('fa-IR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Tehran',
  }).format(date)
}
