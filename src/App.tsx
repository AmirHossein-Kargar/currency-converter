import { ConverterCard } from './components/ConverterCard'
import { Header } from './components/Header'

export default function App() {
  return (
    <div className="app">
      <div className="stage">
        <Header />
        <main>
          <ConverterCard />
        </main>
        <p className="disclaimer">نرخ‌ها اطلاع‌رسانی‌اند و مبنای معامله نیستند.</p>
      </div>
    </div>
  )
}
