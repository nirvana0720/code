// 小車清單的分區外觀：提前出發（綠）／延後回程（橘褐）／當天（藍）各自有實色標題與整區外框，
// 往下捲時仍看得出這台車屬於哪一區。沒有標題的分區（整場沒人提前／延後）不加任何外框。
const TONES = {
  up:     { frame: 'border-teal-700 bg-teal-50',   bar: 'bg-teal-700',  card: 'border-teal-600 bg-teal-50 text-teal-900' },
  down:   { frame: 'border-amber-700 bg-amber-50', bar: 'bg-amber-700', card: 'border-amber-600 bg-amber-50 text-amber-900' },
  normal: { frame: 'border-blue-700 bg-blue-50',   bar: 'bg-blue-700',  card: 'border-blue-600 bg-blue-50 text-blue-900' },
}
const toneOf = (section, direction) => TONES[section.key === 'normal' ? 'normal' : direction]
const countText = section =>
  `${section.rows.length} 台・${section.rows.reduce((n, { g }) => n + g.allMembers.length, 0)} 人`

export function TripSectionSummary({ sections, direction }) {
  const titled = sections.filter(s => s.title)
  if (titled.length === 0) return null
  return (
    <div className="grid grid-cols-2 gap-3 pb-1">
      {titled.map(s => (
        <div key={s.key} className={`border rounded-lg px-4 py-2 ${toneOf(s, direction).card}`}>
          <p className="text-sm font-medium">{s.title}{s.dates && ` ${s.dates}`}</p>
          <p className="text-xl font-bold">{countText(s)}</p>
        </div>
      ))}
    </div>
  )
}

export default function TripSection({ section, direction, children }) {
  if (!section.title) return <div className="space-y-2">{children}</div>
  const tone = toneOf(section, direction)
  return (
    <div className={`border-2 rounded-xl p-2 space-y-2 ${tone.frame}`}>
      <h3 className={`flex items-center gap-3 flex-wrap rounded-lg px-4 py-2 text-lg font-bold text-white ${tone.bar}`}>
        <span>{section.title}</span>
        {section.dates && <span>{section.dates}</span>}
        <span className="ml-auto text-base">{countText(section)}</span>
      </h3>
      {children}
    </div>
  )
}
