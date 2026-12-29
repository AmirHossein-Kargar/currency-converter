type SwapButtonProps = {
  flipped: boolean
  onSwap: () => void
}

export function SwapButton({ flipped, onSwap }: SwapButtonProps) {
  return (
    <button
      type="button"
      className={flipped ? 'swap is-flipped' : 'swap'}
      onClick={onSwap}
      aria-label="تعویض ارز مبدأ و مقصد"
      title="تعویض ارزها"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 5v14M8.5 8.5 12 5l3.5 3.5M8.5 15.5 12 19l3.5-3.5" />
      </svg>
    </button>
  )
}
