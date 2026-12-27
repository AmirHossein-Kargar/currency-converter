import { useCallback, useEffect, useState } from 'react'
import { fetchCurrencies, isAbortError, NetArzError } from '../api/client'
import type { Currency } from '../api/types'

const PINNED = ['USD', 'IRT', 'EUR', 'AED', 'GBP', 'TRY', 'SAR', 'IRR']

type CatalogState = {
  currencies: Currency[]
  status: 'loading' | 'ready' | 'error'
  error: string | null
  reload: () => void
}

export function useCatalog(): CatalogState {
  const [currencies, setCurrencies] = useState<Currency[]>([])
  const [status, setStatus] = useState<CatalogState['status']>('loading')
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const reload = useCallback(() => setAttempt((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()

    fetchCurrencies(controller.signal)
      .then((list) => {
        setCurrencies(sortCurrencies(list))
        setStatus('ready')
        setError(null)
      })
      .catch((reason: unknown) => {
        if (isAbortError(reason)) return
        setStatus('error')
        setError(reason instanceof NetArzError ? reason.message : 'فهرست ارزها دریافت نشد.')
      })

    return () => controller.abort()
  }, [attempt])

  return { currencies, status, error, reload }
}

function sortCurrencies(list: Currency[]) {
  return [...list].sort((a, b) => {
    const aPin = PINNED.indexOf(a.code)
    const bPin = PINNED.indexOf(b.code)
    if (aPin !== -1 || bPin !== -1) {
      if (aPin === -1) return 1
      if (bPin === -1) return -1
      return aPin - bPin
    }
    return a.name.localeCompare(b.name, 'fa')
  })
}
