export const CURRENCY_COUNTRY: Record<string, string> = {
  // Currencies currently supported by EZRate
  USD: 'us',
  AED: 'ae',
  EUR: 'eu',
  GBP: 'gb',
  SAR: 'sa',
  QAR: 'qa',
  OMR: 'om',
  TRY: 'tr',
  BHD: 'bh',
  CNY: 'cn',
  INR: 'in',
  KWD: 'kw',
  JOD: 'jo',
  RUB: 'ru',
  AZN: 'az',
  IQD: 'iq',
  HKD: 'hk',
  CAD: 'ca',
  AUD: 'au',
  CHF: 'ch',
  JPY: 'jp',
  SGD: 'sg',
  MYR: 'my',
  THB: 'th',
  SEK: 'se',
  NOK: 'no',
  DKK: 'dk',
  GEL: 'ge',
  AMD: 'am',
  TMT: 'tm',
  AFN: 'af',
  PKR: 'pk',
  UZS: 'uz',
  TJS: 'tj',
  IRT: 'ir',
  IRR: 'ir',
  // Common currencies that EZRate may add later
  NZD: 'nz',
  ZAR: 'za',
  BRL: 'br',
  MXN: 'mx',
  KRW: 'kr',
  IDR: 'id',
  PHP: 'ph',
  VND: 'vn',
  EGP: 'eg',
  ILS: 'il',
  UAH: 'ua',
  PLN: 'pl',
  CZK: 'cz',
  HUF: 'hu',
}

const FLAG_ALIASES: Record<string, string> = {
  'european-union': 'eu',
  'united-states': 'us',
  'united-kingdom': 'gb',
  uk: 'gb',
  'south-korea': 'kr',
  'south-africa': 'za',
  'new-zealand': 'nz',
  'saudi-arabia': 'sa',
  'united-arab-emirates': 'ae',
  'czech-republic': 'cz',
  czechia: 'cz',
  russia: 'ru',
  turkey: 'tr',
  vietnam: 'vn',
  'hong-kong': 'hk',
  singapore: 'sg',
  malaysia: 'my',
  thailand: 'th',
  sweden: 'se',
  norway: 'no',
  denmark: 'dk',
  georgia: 'ge',
  armenia: 'am',
  turkmenistan: 'tm',
  afghanistan: 'af',
  pakistan: 'pk',
  uzbekistan: 'uz',
  tajikistan: 'tj',
  iran: 'ir',
  iraq: 'iq',
  jordan: 'jo',
  kuwait: 'kw',
  bahrain: 'bh',
  qatar: 'qa',
  oman: 'om',
  switzerland: 'ch',
  japan: 'jp',
  china: 'cn',
  india: 'in',
  canada: 'ca',
  australia: 'au',
  azerbaijan: 'az',
}

const LOCAL_FLAGS = new Set(Object.values(CURRENCY_COUNTRY))

export function resolveFlagCode(currency: { code: string; flag?: string }): string | null {
  const raw = currency.flag?.trim().toLowerCase()
  if (raw) {
    const alias = FLAG_ALIASES[raw] ?? raw
    if (/^[a-z]{2}$/.test(alias)) return alias
  }
  return CURRENCY_COUNTRY[currency.code.toUpperCase()] ?? null
}

export function flagSources(currency: { code: string; flag?: string }): string[] {
  const code = resolveFlagCode(currency)
  if (!code) return []
  const sources: string[] = []
  if (LOCAL_FLAGS.has(code)) sources.push(`/flags/${code}.png`)
  sources.push(`https://flagcdn.com/w40/${code}.png`)
  return sources
}
