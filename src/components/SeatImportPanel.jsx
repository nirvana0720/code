// 座位匯入：上傳山上的「戒子名牌座位貼條」PDF → 依姓名比對本活動報名紀錄 → 預覽 → 確認寫入
// 貼條上也有寮號：只比對、標出不同的人，勾選後才會一起更新
import { useState } from 'react'
import { extractPdfItems } from '../lib/pdfTextExtract'
import { parseSeatLabels } from '../lib/seatLabelPdf'
import { updateSeats } from '../lib/mountainDataImport'
import { buildSeatRows, pickedReg, roomDiffers, missingRegs, repeatedPicks, seatPayload, oldSeat } from '../lib/seatImportRows'
import { getDisplayName } from '../lib/eventDetailHelpers'

const classLabel = r => (r.students?.student_classes ?? [])
  .map(c => [c.class_name, c.group_name].filter(Boolean).join(' ')).join('/') || (r.student_id ? '' : '訪客')

export default function SeatImportPanel({ eventId, registrations, onImported }) {
  const [busy, setBusy] = useState('') // '' | 'parsing' | 'saving'
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [rows, setRows] = useState([])
  const [problems, setProblems] = useState([])
  const [updateRooms, setUpdateRooms] = useState(false)

  const shown = rows.filter(r => r.status !== 'notfound')
  const notFound = rows.filter(r => r.status === 'notfound')
  const diffRooms = shown.filter(r => r.included && roomDiffers(r))
  const missing = rows.length ? missingRegs(rows, registrations) : []

  const patch = (key, change) => setRows(prev => prev.map(r => (r.key === key ? { ...r, ...change } : r)))

  async function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy('parsing'); setError(''); setMessage(''); setRows([]); setProblems([]); setUpdateRooms(false)
    try {
      const parsed = (await extractPdfItems(file)).map(parseSeatLabels)
      const labels = parsed.flatMap(p => p.labels)
      setProblems(parsed.flatMap(p => p.problems))
      if (labels.length === 0) setError('沒有讀到座位資料，請確認是山上的「名牌座位貼條」PDF（掃描成圖片的讀不到）')
      else setRows(buildSeatRows(labels, registrations))
    } catch (err) {
      setError('PDF 解析失敗：' + err.message)
    }
    setBusy('')
  }

  async function handleConfirm() {
    const matches = seatPayload(rows, updateRooms)
    if (matches.length === 0) { setError('沒有勾選任何要寫入的資料'); return }
    const repeated = repeatedPicks(rows)
    if (repeated.length > 0) { setError(`${repeated.join('、')} 有兩張貼條選到同一筆報名，請只留一張`); return }
    setBusy('saving'); setError('')
    const { success, updated, error: err } = await updateSeats(eventId, matches)
    setBusy('')
    if (!success) { setError(`寫入失敗（已完成 ${updated} 筆）：${err}`); return }
    const rooms = matches.filter(m => m.dormitory_room).length
    setMessage(`✅ 已寫入 ${updated} 筆座位${rooms ? `，並更新 ${rooms} 筆寮號` : ''}`)
    setRows([]); setProblems([])
    onImported?.()
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <div>
          <h3 className="font-bold text-gray-800">🪑 座位匯入</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            上傳山上寄回的名牌座位貼條 PDF，系統會依姓名把座位填進每個人的報名資料。山上重發新版時，再匯入一次就會更新。
          </p>
        </div>
        <label className="shrink-0 inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg cursor-pointer transition-colors">
          {busy === 'parsing' ? '解析中…' : '📄 上傳座位 PDF'}
          <input type="file" accept=".pdf" onChange={handleFile} disabled={!!busy} className="hidden" />
        </label>
      </div>

      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      {message && <p className="text-sm text-green-700 mb-3">{message}</p>}
      {problems.length > 0 && (
        <p className="text-sm text-red-600 mb-3">⚠️ 這幾張貼條讀不完整，請對照 PDF 手動填寫：{problems.join('、')}</p>
      )}

      {rows.length > 0 && (
        <>
          <div className="flex gap-4 text-sm mb-3 flex-wrap">
            <span className="text-gray-700">共 {rows.length} 張貼條</span>
            <span className="text-green-700">✅ 匹配 {rows.filter(r => r.status === 'matched').length} 筆</span>
            <span className="text-amber-700">⚠️ 重複姓名 {rows.filter(r => r.status === 'duplicate').length} 筆</span>
            <span className="text-gray-500">❌ 未找到 {notFound.length} 筆</span>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-lg mb-4">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  {['納入', '編號', '姓名', '座位', '貼條寮號', '對應報名紀錄'].map(h => (
                    <th key={h} className="px-3 py-2 text-left whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map(r => {
                  const reg = pickedReg(r)
                  const differs = roomDiffers(r)
                  const before = oldSeat(r)
                  return (
                    <tr key={r.key} className={r.status === 'duplicate' ? 'bg-amber-50/50' : ''}>
                      <td className="px-3 py-2">
                        <input type="checkbox" checked={r.included} disabled={!r.registrationId}
                          onChange={e => patch(r.key, { included: e.target.checked })} className="w-4 h-4 accent-blue-600" />
                      </td>
                      <td className="px-3 py-2 text-gray-500">{r.code}</td>
                      <td className="px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {r.seat}
                        {before && before !== r.seat && <span className="block text-xs text-amber-700">原本：{before}</span>}
                      </td>
                      <td className={`px-3 py-2 whitespace-nowrap ${differs ? 'bg-yellow-100' : ''}`}>
                        {r.room || '—'}
                        {differs && <span className="block text-xs text-amber-800">系統：{reg.dormitory_room || '（還沒有）'}</span>}
                      </td>
                      <td className="px-3 py-2">
                        {r.status === 'matched' ? (
                          <span className="text-gray-600">{reg?.student_id ?? ''} {reg ? classLabel(reg) : ''}</span>
                        ) : (
                          <select value={r.registrationId} className="border border-amber-300 rounded px-2 py-1 text-sm"
                            onChange={e => patch(r.key, { registrationId: e.target.value, included: !!e.target.value })}>
                            <option value="">⚠️ 重複姓名，請選擇…</option>
                            {r.candidates.map(c => (
                              <option key={c.registration_id} value={c.registration_id}>{c.student_id ?? getDisplayName(c)}　{classLabel(c)}</option>
                            ))}
                          </select>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {notFound.length > 0 && (
            <p className="text-sm text-gray-600 mb-3">❌ 未找到（不在本活動報名紀錄中，不會寫入）：{notFound.map(r => `${r.name}（${r.seat}）`).join('、')}</p>
          )}
          {missing.length > 0 && (
            <p className="text-sm text-gray-600 mb-3">ℹ️ 有報名、但貼條上沒有的人（{missing.length} 位）：{missing.map(r => getDisplayName(r)).join('、')}</p>
          )}
          {diffRooms.length > 0 && (
            <label className="flex items-start gap-2 text-sm text-amber-900 bg-yellow-50 border border-yellow-300 rounded-lg px-3 py-2 mb-3 cursor-pointer">
              <input type="checkbox" checked={updateRooms} onChange={e => setUpdateRooms(e.target.checked)} className="w-4 h-4 mt-0.5 accent-blue-600" />
              <span>有 {diffRooms.length} 位的寮號跟系統不同（黃色格）。勾選後，會一起改成貼條上的寮號；不勾就只寫入座位。</span>
            </label>
          )}

          <button onClick={handleConfirm} disabled={!!busy}
            className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-5 py-2 rounded-lg transition-colors disabled:opacity-50">
            {busy === 'saving' ? '寫入中…' : '確認匯入'}
          </button>
        </>
      )}
    </div>
  )
}
