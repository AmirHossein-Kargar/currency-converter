export function Header() {
  return (
    <header className="brand">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M7 8h10M14 5l3 3-3 3M17 16H7M10 13l-3 3 3 3" />
        </svg>
      </span>
      <div className="brand-copy">
        <h1>مبدل ارز</h1>
        <p>نرخ بازار به تومان</p>
      </div>
    </header>
  )
}
