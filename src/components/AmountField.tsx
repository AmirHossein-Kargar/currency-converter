import type { Currency } from '../api/types'
import { CurrencySelect } from './CurrencySelect'
import { sanitizeAmountInput } from '../lib/money'

type AmountFieldProps = {
  label: string
  selectLabel: string
  value: string
  readOnly?: boolean
  pending?: boolean
  currencies: Currency[]
  selected: Currency
  menuOpen: boolean
  onMenuToggle: () => void
  onMenuClose: () => void
  onAmountChange?: (value: string) => void
  onCurrencyChange: (code: string) => void
}

export function AmountField({
  label,
  selectLabel,
  value,
  readOnly,
  pending,
  currencies,
  selected,
  menuOpen,
  onMenuToggle,
  onMenuClose,
  onAmountChange,
  onCurrencyChange,
}: AmountFieldProps) {
  const quoteSuffix = selected.code === 'IRT' ? 'تومان' : selected.code === 'IRR' ? 'ریال' : null

  // Sanitize the input value to always use English digits
  const sanitizedValue = value === '—' ? value : sanitizeAmountInput(value)

  // For display: add the Toman/Rial suffix for Iranian currencies in read-only mode
  const displayValue = readOnly && quoteSuffix
    ? `${sanitizedValue} ${quoteSuffix}`
    : sanitizedValue

  return (
    <div className={pending ? 'field is-pending' : 'field'}>
      <label className="field-label">
        <span className="sr-only">{label}</span>
        {readOnly ? (
          <output className="amount" dir="rtl" aria-live="polite">
            {displayValue}
          </output>
        ) : (
          <input
            className="amount"
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={sanitizedValue}
            aria-label={label}
            onChange={(event) => onAmountChange?.(sanitizeAmountInput(event.target.value))}
          />
        )}
      </label>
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
