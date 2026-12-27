import type { Currency } from '../api/types'
import { CurrencySelect } from './CurrencySelect'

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
  return (
    <div className={pending ? 'field is-pending' : 'field'}>
      <label className="field-label">
        <span className="sr-only">{label}</span>
        {readOnly ? (
          <output className="amount" dir="rtl" aria-live="polite">
            {value}
          </output>
        ) : (
          <input
            className="amount"
            dir="ltr"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={value}
            aria-label={label}
            onChange={(event) => onAmountChange?.(event.target.value)}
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
