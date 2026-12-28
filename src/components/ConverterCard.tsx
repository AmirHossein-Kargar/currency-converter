import { useMemo, useState } from 'react'
import type { Currency } from '../api/types'
import { useCatalog } from '../hooks/useCatalog'
import { useConversion } from '../hooks/useConversion'
import { formatMoney, formatRate, formatUpdated, sanitizeAmountInput } from '../lib/money'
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
  const resultText =
    currentResult && (conversion.status === 'ready' || conversion.status === 'loading')
      ? formatMoney(currentResult.result, currentResult.to)
      : '—'

  const swap = () => {
    setFromCode(toCode)
    setToCode(fromCode)
    setFlipped((value) => !value)
    setMenu(null)
  }

  if (catalog.status === 'error') {
    return (
      <section className="panel" aria-labelledby="converter-title">
        <h2 id="converter-title" className="sr-only">
          تبدیل ارز
        </h2>
        <div className="notice" role="alert">
          <p>{catalog.error}</p>
          <button type="button" className="text-button" onClick={catalog.reload}>
            تلاش دوباره
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="panel" aria-labelledby="converter-title">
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
          onAmountChange={(value) => setAmount(sanitizeAmountInput(value))}
          onCurrencyChange={setFromCode}
        />
        <div className="bridge">
          <span className="bridge-line" />
          <SwapButton flipped={flipped} onSwap={swap} />
        </div>
        <AmountField
          label="مبلغ تبدیل‌شده"
          selectLabel="ارز مقصد"
          value={resultText}
          readOnly
          pending={conversion.status === 'loading'}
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
          rate={currentResult?.rate}
          status={isLoading ? 'loading' : conversion.status}
        />
        <Updated meta={conversion.meta} status={conversion.status} />
        {conversion.status === 'invalid' || conversion.status === 'error' ? (
          <div className="notice notice-inline" role="alert">
            <p>{conversion.error}</p>
            {conversion.status === 'error' ? (
              <button type="button" className="text-button" onClick={conversion.reload}>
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
  else if (rate != null) text = `نرخ میانگین  ·  ۱ ${from.name} = ${formatRate(rate, to.code)} ${to.name}`

  return (
    <p className="rate">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 16l5-5 3.5 3.5L20 7" />
        <path d="M14 7h6v6" />
      </svg>
      <span>{text}</span>
    </p>
  )
}

function Updated({
  meta,
  status,
}: {
  meta: { asOf?: string; isDelayed?: boolean; delayedMinutes?: number } | null
  status: string
}) {
  if (!meta?.asOf || status === 'idle' || status === 'invalid') return null
  const delayed = meta.isDelayed || (meta.delayedMinutes ?? 0) > 0
  return (
    <p className="updated">
      آخرین به‌روزرسانی: {formatUpdated(meta.asOf)}
      {delayed ? `  ·  تأخیر ${formatRate(meta.delayedMinutes ?? 0, 'IRT')} دقیقه` : null}
      <span>  ·  EZRate</span>
    </p>
  )
}

function findCurrency(currencies: Currency[], code: string): Currency {
  return currencies.find((currency) => currency.code === code) ?? { code, name: code }
}
