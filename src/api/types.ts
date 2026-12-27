export type Currency = {
  code: string
  name: string
  nameEn?: string
  symbol?: string
  flag?: string
  unit?: number
  proOnly?: boolean
}

export type RateSide = 'mid' | 'buy' | 'sell'

export type ConvertResult = {
  from: string
  to: string
  amount: number
  side: RateSide
  rate: number
  result: number
}

export type RateMeta = {
  asOf?: string
  delayedMinutes?: number
  isDelayed?: boolean
  plan?: string
  refreshIntervalMinutes?: number
  usdIrt?: number
  source?: string
}

export type ApiFailure = {
  code: string
  message: string
  status: number
}
