// 職責：刷卡頁總覽畫面下方「我負責的班級」外框（班長／學長才會出現；沒有職務時畫面完全不變）。
// 資料：kiosk_get_leader_overview 回傳（getLeaderOverview）；畫面資料由 leaderView.js 整理。
// 鐵律：這一區出任何錯都不能影響刷卡報名 → 外層包錯誤邊界，壞掉就整區不顯示。
// 刷卡頁會載入這個檔：不可 import chart.js 或 src/components/dashboard/ 底下任何東西。
import { Component, useMemo } from 'react'
import LeaderRoleSection from './LeaderRoleSection'
import { buildLeaderPanelView, shouldCollapseRoles } from '../../lib/dashboard/leaderView'

class SilentBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err) {
    console.warn('[LeaderClassPanel] 顯示失敗，整區略過：', err)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

// 每換一份 overview 加一，當作職務區塊的 key 前綴（換人時收合狀態重來）
let overviewGen = 0

function PanelContent({ overview, today, onToggle }) {
  const view = useMemo(() => buildLeaderPanelView(overview, today || new Date()), [overview, today])
  const gen = useMemo(() => ++overviewGen, [overview])
  if (!view) return null
  const collapse = shouldCollapseRoles(view)

  return (
    <section className="mb-6 border-2 border-blue-200 bg-blue-50 rounded-2xl p-4 space-y-5">
      <h3 className="text-kiosk-lg font-bold text-blue-900">我負責的班級</h3>

      {view.missing.map((text, i) => (
        <p key={`m${i}`} className="text-kiosk-sm text-gray-600 bg-white border border-gray-200 rounded-xl px-3 py-2">{text}</p>
      ))}

      {/* 兼 2 個以上職務：每個職務收合成摘要列；換人（overview 換掉）時 key 換新，全部回到收合 */}
      {view.roles.map(r => (
        <LeaderRoleSection key={`${gen}|${r.key}`} role={r} collapsible={collapse} defaultOpen={false} onToggle={onToggle} />
      ))}
    </section>
  )
}

export default function LeaderClassPanel({ overview, today, onToggle }) {
  if (!overview) return null
  return (
    // 換人時 overview 會先清成 null（整區卸載），錯誤邊界下次重新開始
    <SilentBoundary>
      <PanelContent overview={overview} today={today} onToggle={onToggle} />
    </SilentBoundary>
  )
}
