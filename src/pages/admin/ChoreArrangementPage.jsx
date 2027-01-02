import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import AdminLayout from '../../components/AdminLayout'
import { getAllEvents } from '../../lib/supabase'
import { readPageCache, writePageCache } from '../../lib/pageCache'

const STATUS_LABEL = { draft: '草稿', active: '進行中', closed: '已結束' }
const STATUS_COLOR = {
  draft:  'bg-gray-100 text-gray-500',
  active: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-400',
}

function formatDate(d) {
  if (!d) return ''
  const dt = new Date(d)
  return `${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}`
}

// 這一頁要列出的活動
const listed = events => (events || []).filter(ev => ev.is_chore_event && ev.status === 'active' && !ev.archived_at)

export default function ChoreArrangementPage() {
  const navigate = useNavigate()
  // 剛才看過就先顯示，背景再更新（見 pageCache.js）
  const [events, setEvents] = useState(() => listed(readPageCache('events')))
  const [loading, setLoading] = useState(() => !readPageCache('events'))
  const [refreshing, setRefreshing] = useState(() => (readPageCache('events') ? 'busy' : ''))

  useEffect(() => {
    getAllEvents({ excludeCanary: true }).then(({ events, error }) => {
      if (error && readPageCache('events')) { setRefreshing('error'); return }
      if (!error) writePageCache('events', events)
      setEvents(listed(events))
      setLoading(false)
      setRefreshing('')
    })
  }, [])

  return (
    <AdminLayout refreshing={refreshing}>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-gray-800">排坡系統</h1>
          <p className="text-sm text-gray-500 mt-0.5">選擇福慧出坡活動後進行匯入坡務表、自動排坡與手動微調</p>
        </div>

        {loading ? (
          <div className="text-center py-20 text-gray-400">載入中…</div>
        ) : events.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            目前沒有進行中的福慧出坡活動
            <p className="text-xs text-gray-400 mt-2">請先到活動設定裡打開「福慧出坡」開關</p>
          </div>
        ) : (
          <div className="space-y-2">
            {events.map(ev => (
              <button
                key={ev.event_id}
                onClick={() => navigate(`/admin/chore-arrangement/${ev.event_id}`)}
                className="w-full text-left bg-white border rounded-xl px-5 py-4 shadow-sm hover:border-amber-400 hover:shadow-md transition-all group"
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-semibold text-gray-800 group-hover:text-amber-700 transition-colors flex-1">
                    {ev.name}
                  </span>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLOR[ev.status]}`}>
                    {STATUS_LABEL[ev.status]}
                  </span>
                  <span className="text-sm text-gray-400 shrink-0">
                    {formatDate(ev.date_start)}
                    {ev.date_end && ev.date_end !== ev.date_start && ` — ${formatDate(ev.date_end)}`}
                  </span>
                  <span className="text-amber-600 text-sm group-hover:translate-x-1 transition-transform">→</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  )
}
