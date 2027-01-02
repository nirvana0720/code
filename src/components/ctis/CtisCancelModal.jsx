// CTIS 匯出 ③：「匯出取消名單」視窗——列出已取消的人（含取消時間），勾選後下載只有學員編號、姓名、法名的 Excel，
// 到 CTIS 批次取消。沒有學編的人列在下方，請師父到 CTIS 手動取消。整理規則在 src/lib/ctis/ctisCancelList.js。
import { useEffect, useMemo, useState } from 'react'
import { getCtisCancelData } from '../../lib/supabase'
import { buildCancelList, cancelledSince } from '../../lib/ctis/ctisCancelList'
import { downloadCtisCancelXlsx } from '../../lib/ctis/ctisExport'

const fmtTime = t => new Date(t).toLocaleString('zh-TW', {
  year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
})

export default function CtisCancelModal({ event, onClose, onDownloaded }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [since, setSince] = useState('')
  const [unchecked, setUnchecked] = useState(() => new Set()) // 預設全選，只記取消勾選的人

  useEffect(() => {
    let closed = false
    getCtisCancelData(event.event_id).then(({ data, error: err }) => {
      if (closed) return
      if (err) setError(err)
      else setList(buildCancelList(data))
    })
    return () => { closed = true }
  }, [event.event_id])

  const shown = useMemo(() => cancelledSince(list?.exportable, since), [list, since])
  const manual = useMemo(() => cancelledSince(list?.manual, since), [list, since])
  const chosen = shown.filter(r => !unchecked.has(r.key))
  const allChecked = shown.length > 0 && chosen.length === shown.length

  function toggle(keys, checked) {
    setUnchecked(prev => {
      const next = new Set(prev)
      for (const k of keys) { if (checked) next.delete(k); else next.add(k) }
      return next
    })
  }

  function handleDownload() {
    const fileName = downloadCtisCancelXlsx(event, chosen)
    const rest = manual.length > 0 ? ` 另有 ${manual.length} 人沒有學編，請到 CTIS 手動取消。` : ''
    onDownloaded(`✅ 已下載「${fileName}」，共 ${chosen.length} 人。${rest}`)
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-label="匯出取消名單" className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="p-5 pb-3 space-y-2">
          <p className="text-lg font-bold text-gray-800">匯出取消名單</p>
          <p className="text-base text-gray-600">下載後到 CTIS 按「搜尋學員」上傳，全選後按「取消報名」。取消後又重新報名的人不會列在這裡。</p>
          <p className="text-base text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            系統不知道誰已經匯到 CTIS。還沒匯入 CTIS 就先取消、或之前已經在 CTIS 取消過的人，請看取消時間，把勾選拿掉。
          </p>
        </div>

        <div className="px-5 overflow-y-auto space-y-4">
          {error && <p className="text-base text-red-600">{error}</p>}
          {!list && !error && <p className="text-base text-gray-500 py-6 text-center">讀取取消紀錄中…</p>}
          {list && (
            <>
              <div className="flex items-center gap-2 flex-wrap text-base text-gray-700">
                <label htmlFor="ctis-cancel-since">只列這個時間之後取消的：</label>
                <input id="ctis-cancel-since" type="datetime-local" value={since} onChange={e => setSince(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-1.5" />
                {since && (
                  <button type="button" onClick={() => setSince('')}
                    className="border border-gray-300 text-gray-600 hover:bg-gray-50 px-3 py-1.5 rounded-lg">全部列出</button>
                )}
              </div>

              {shown.length === 0 ? (
                <p className="text-base text-gray-500 bg-gray-50 border rounded-lg px-4 py-6 text-center">沒有可以匯出的取消名單。</p>
              ) : (
                <table className="w-full text-base border border-gray-200">
                  <thead className="bg-gray-50 text-gray-600 text-sm">
                    <tr>
                      <th className="px-3 py-2 text-left w-12">
                        <input type="checkbox" aria-label="全選" className="w-5 h-5 accent-amber-600" checked={allChecked}
                          onChange={e => toggle(shown.map(r => r.key), e.target.checked)} />
                      </th>
                      <th className="px-3 py-2 text-left">學員編號</th>
                      <th className="px-3 py-2 text-left">姓名</th>
                      <th className="px-3 py-2 text-left">法名</th>
                      <th className="px-3 py-2 text-left">取消時間</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {shown.map(r => (
                      <tr key={r.key}>
                        <td className="px-3 py-2">
                          <input type="checkbox" aria-label={`匯出 ${r.name}`} className="w-5 h-5 accent-amber-600"
                            checked={!unchecked.has(r.key)} onChange={e => toggle([r.key], e.target.checked)} />
                        </td>
                        <td className="px-3 py-2 font-mono">{r.ctisId}</td>
                        <td className="px-3 py-2 font-medium text-gray-800">{r.name}</td>
                        <td className="px-3 py-2 text-gray-700">{r.dharmaName}</td>
                        <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{fmtTime(r.cancelledAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {manual.length > 0 && (
                <div className="border border-orange-200 bg-orange-50 rounded-lg p-3 space-y-2">
                  <p className="text-base font-bold text-gray-800">✋ 需到 CTIS 手動取消（{manual.length} 人）</p>
                  <p className="text-sm text-gray-600">這些人沒有學編，不會放進 Excel。如果曾經在 CTIS 報名，請到 CTIS 用姓名查詢後取消。</p>
                  <ul className="text-base text-gray-800 space-y-1">
                    {manual.map(r => (
                      <li key={r.key}>
                        <b>{r.name || '（沒有姓名）'}</b>{r.host && `　代報：${r.host}`}
                        <span className="text-sm text-gray-600">　{r.reason}（{fmtTime(r.cancelledAt)} 取消）</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        <div className="p-5 pt-3 flex justify-end gap-2">
          <button onClick={onClose} className="border border-gray-300 text-gray-600 hover:bg-gray-50 text-base px-4 py-2 rounded-lg">關閉</button>
          <button onClick={handleDownload} disabled={chosen.length === 0}
            className="bg-green-600 hover:bg-green-700 text-white text-base font-semibold px-5 py-2 rounded-lg disabled:opacity-40">
            ⬇️ 下載取消名單（{chosen.length} 人）
          </button>
        </div>
      </div>
    </div>
  )
}
