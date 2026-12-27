const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const INTEGER_QUOTES = new Set(['IRT', 'IRR'])

export type ParsedAmount =
  | { state: 'empty' }
  | { state: 'invalid' }
  | { state: 'ok'; value: number }

export function normalizeDigits(input: string) {
  return input
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[٬،,\s]/g, '')
    .replace(/٫/g, '.')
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

export function parseAmount(input: string): ParsedAmount {
  const raw = normalizeDigits(input).trim()
  if (raw === '' || raw === '.') return { state: 'empty' }
  if (!/^\d+(\.\d+)?$/.test(raw)) return { state: 'invalid' }
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0 || value > 1_000_000_000_000_000) {
    return { state: 'invalid' }
  }
  return { state: 'ok', value }
}

export function formatMoney(value: number, code: string) {
  const maximumFractionDigits = INTEGER_QUOTES.has(code) ? 0 : 4
  return new Intl.NumberFormat('fa-IR', {
    maximumFractionDigits,
    minimumFractionDigits: 0,
  }).format(value)
}

export function formatRate(value: number, quote: string) {
  const maximumFractionDigits = INTEGER_QUOTES.has(quote) ? (Number.isInteger(value) ? 0 : 2) : value >= 1 ? 4 : 6
  return new Intl.NumberFormat('fa-IR', { maximumFractionDigits }).format(value)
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

export function flagEmoji(flag: string | undefined) {
  if (!flag || !/^[a-z]{2}$/i.test(flag)) return ''
  const points = [...flag.toUpperCase()].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65)
  return String.fromCodePoint(...points)
}
