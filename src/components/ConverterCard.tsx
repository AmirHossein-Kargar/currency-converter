import { useMemo, useState } from 'react'
import type { Currency } from '../api/types'
import { useCatalog } from '../hooks/useCatalog'
import { useConversion } from '../hooks/useConversion'
import { formatRate, formatUpdated } from '../lib/money'
import { AmountField } from './AmountField'
import { SwapButton } from './SwapButton'

export function ConverterCard() {
  const catalog = useCatalog()
  const [fromCode, setFromCode] = useState('USD')
  const [toCode, setToCode] = useState('IRT')
  const [amount, setAmount] = useState('100')
  const [menu, setMenu] = useState<'from' | 'to' | null>(null)
  const [flipped, setFlipped] = useState(false)
  const conversion = useConversion(fromCode, toCode, amount)

  const from = useMemo(
    () => findCurrency(catalog.currencies, fromCode),
    [catalog.currencies, fromCode],
  )
  const to = useMemo(() => findCurrency(catalog.currencies, toCode), [catalog.currencies, toCode])

  const currentResult =
    conversion.result?.from === fromCode && conversion.result?.to === toCode
      ? conversion.result
      : null
  const isLoading =
    conversion.status === 'loading' || (conversion.status === 'ready' && !currentResult)
  const resultValue =
    currentResult && (conversion.status === 'ready' || conversion.status === 'loading')
      ? String(currentResult.result)
      : '—'
  const copyValue =
    currentResult && conversion.status === 'ready' ? String(currentResult.result) : undefined
  const effectiveRate =
    currentResult && currentResult.amount > 0
      ? currentResult.result / currentResult.amount
      : currentResult?.rate

  const swap = () => {
    setFromCode(toCode)
    setToCode(fromCode)
    setFlipped((value) => !value)
    setMenu(null)
  }

  if (catalog.status === 'error') {
    return (
      <section className="panel panel-error" aria-labelledby="converter-title">
        <h2 id="converter-title" className="sr-only">
          تبدیل ارز
        </h2>
        <div className="notice" role="alert">
          <span className="notice-icon" aria-hidden="true">
            <AlertIcon />
          </span>
          <p>{catalog.error}</p>
          <button type="button" className="text-button" onClick={catalog.reload}>
            تلاش دوباره
          </button>
        </div>
      </section>
    )
  }

  return (
    <section
      className="panel"
      aria-labelledby="converter-title"
      aria-busy={catalog.status === 'loading'}
    >
      <h2 id="converter-title" className="sr-only">
        تبدیل ارز
      </h2>
      <div className="fields">
        <AmountField
          label="مبلغ"
          selectLabel="ارز مبدأ"
          value={amount}
          currencies={catalog.currencies}
          selected={from}
          menuOpen={menu === 'from'}
          onMenuToggle={() => setMenu('from')}
          onMenuClose={() => setMenu(null)}
          onAmountChange={setAmount}
          onCurrencyChange={setFromCode}
        />
        <div className="bridge">
          <span className="bridge-line" />
          <SwapButton flipped={flipped} onSwap={swap} />
        </div>
        <AmountField
          label="مبلغ تبدیل‌شده"
          selectLabel="ارز مقصد"
          value={resultValue}
          readOnly
          pending={conversion.status === 'loading'}
          copyValue={copyValue}
          currencies={catalog.currencies}
          selected={to}
          menuOpen={menu === 'to'}
          onMenuToggle={() => setMenu('to')}
          onMenuClose={() => setMenu(null)}
          onCurrencyChange={setToCode}
        />
      </div>

      <footer className="rate-block">
        <RateLine
          from={from}
          to={to}
          rate={effectiveRate}
          status={isLoading ? 'loading' : conversion.status}
        />
        <Updated meta={conversion.meta} status={conversion.status} />
        {conversion.status === 'invalid' || conversion.status === 'error' ? (
          <div
            className={`notice-inline ${conversion.status === 'invalid' ? 'is-invalid' : 'is-error'}`}
            role="alert"
          >
            <span className="notice-inline-icon" aria-hidden="true">
              <AlertIcon />
            </span>
            <p>{conversion.error}</p>
            {conversion.status === 'error' ? (
              <button
                type="button"
                className="text-button text-button-small"
                onClick={conversion.reload}
              >
                تلاش دوباره
              </button>
            ) : null}
          </div>
        ) : null}
      </footer>
    </section>
  )
}

function RateLine({
  from,
  to,
  rate,
  status,
}: {
  from: Currency
  to: Currency
  rate: number | undefined
  status: string
}) {
  let text = 'نرخ پس از وارد کردن مبلغ نمایش داده می‌شود'
  if (status === 'invalid') text = 'مبلغ برای محاسبه نرخ معتبر نیست'
  else if (status === 'error') text = 'نرخ در دسترس نیست'
  else if (status === 'loading' && rate == null) text = 'در حال دریافت نرخ'
  else if (rate != null) text = `۱ ${from.name} = ${formatRate(rate, to.code)} ${to.name}`

  return (
    <div className="rate-row">
      <span
        className={status === 'loading' ? 'rate-icon is-loading' : 'rate-icon'}
        aria-hidden="true"
      >
        {status === 'loading' ? <span className="spinner" /> : <TrendIcon />}
      </span>
      <div className="rate-copy">
        <span className="rate-label">نرخ میانگین</span>
        <span className="rate-value">{text}</span>
      </div>
    </div>
  )
}

function Updated({
  meta,
  status,
}: {
  meta: { asOf?: string; isDelayed?: boolean; delayedMinutes?: number } | null
  status: string
}) {
  if (!meta?.asOf || status === 'idle' || status === 'invalid' || status === 'error') return null
  const delayed = meta.isDelayed || (meta.delayedMinutes ?? 0) > 0
  return (
    <div className="rate-meta">
      <span className="updated">آخرین به‌روزرسانی: {formatUpdated(meta.asOf)}</span>
      <div className="rate-meta-end">
        {delayed ? (
          <span className="delayed-badge">
            تأخیر {formatRate(meta.delayedMinutes ?? 0, 'IRT')} دقیقه
          </span>
        ) : null}
        <span className="source-badge" dir="ltr">
          <span className="source-dot" aria-hidden="true" />
          EZRate
        </span>
      </div>
    </div>
  )
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 8v5" />
      <path d="M12 16.5h.01" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  )
}

function TrendIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 16l5-5 3.5 3.5L20 7" />
      <path d="M14 7h6v6" />
    </svg>
  )
}

function findCurrency(currencies: Currency[], code: string): Currency {
  return currencies.find((currency) => currency.code === code) ?? { code, name: code }
}
