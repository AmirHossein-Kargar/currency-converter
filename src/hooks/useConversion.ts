import { useEffect, useState } from 'react'
import { convertCurrency, isAbortError, EzRateError } from '../api/client'
import type { ConvertResult, RateMeta } from '../api/types'
import { parseAmount } from '../lib/money'

const REFRESH_MS = 30 * 60 * 1000

export type ConversionView = {
  status: 'idle' | 'loading' | 'ready' | 'invalid' | 'error'
  result: ConvertResult | null
  meta: RateMeta | null
  error: string | null
  reload: () => void
}

export function useConversion(from: string, to: string, amountText: string): ConversionView {
  const [status, setStatus] = useState<ConversionView['status']>('loading')
  const [result, setResult] = useState<ConvertResult | null>(null)
  const [meta, setMeta] = useState<RateMeta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const refresh = window.setInterval(() => setTick((value) => value + 1), REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') setTick((value) => value + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    const parsed = parseAmount(amountText)
    if (parsed.state === 'empty') {
      setStatus('idle')
      setResult(null)
      setError(null)
      return
    }
    if (parsed.state === 'invalid') {
      setStatus('invalid')
      setResult(null)
      setError('مبلغ را درست وارد کنید.')
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setStatus((current) => (current === 'ready' ? 'ready' : 'loading'))
      setError(null)
      convertCurrency({ from, to, amount: parsed.value, side: 'mid' }, controller.signal)
        .then((payload) => {
          setResult(payload.result)
          setMeta(payload.meta)
          setStatus('ready')
        })
        .catch((reason: unknown) => {
          if (isAbortError(reason)) return
          setStatus('error')
          setResult(null)
          setError(reason instanceof EzRateError ? reason.message : 'تبدیل انجام نشد.')
        })
    }, 280)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [from, to, amountText, tick])

  return {
    status,
    result,
    meta,
    error,
    reload: () => setTick((value) => value + 1),
  }
}
