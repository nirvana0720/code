// CTIS 匯出 ②「其他人預設」裡的車程：小時、分兩格，加上「存成精舍預設」（以後新活動自動帶入）。
// 換算一律用 src/lib/ctis/ctisTravel.js。
import { useState } from 'react'
import { minutesText, normMinutes, toMinutes } from '../../lib/ctis/ctisTravel'

const inputCls = 'border border-gray-300 rounded-lg px-2 py-1.5 text-base bg-white w-16'

export default function CtisTravelTime({ minutes, onChange, defaultMinutes, onSaveDefault }) {
  const value = normMinutes(minutes)
  const [hm, setHm] = useState({ h: value === null ? '' : String(Math.floor(value / 60)), m: value === null ? '' : String(value % 60) })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null) // { ok, text }

  const bad = (hm.h !== '' || hm.m !== '') && toMinutes(hm.h, hm.m) === null
  const saved = normMinutes(defaultMinutes)

  function change(patch) {
    const next = { ...hm, ...patch }
    setHm(next)
    setNote(null)
    onChange(toMinutes(next.h, next.m))
  }

  async function saveDefault() {
    setBusy(true)
    const err = await onSaveDefault(value)
    setBusy(false)
    setNote(err ? { ok: false, text: err } : { ok: true, text: `✅ 已存成精舍預設：${minutesText(value)}，以後新活動會自動帶入。` })
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-base text-gray-700 w-24 shrink-0">車程</span>
        <input type="number" min="0" max="23" aria-label="車程小時" className={inputCls} value={hm.h} onChange={e => change({ h: e.target.value })} />
        <span className="text-base text-gray-700">小時</span>
        <input type="number" min="0" max="59" aria-label="車程分鐘" className={inputCls} value={hm.m} onChange={e => change({ m: e.target.value })} />
        <span className="text-base text-gray-700">分</span>
        <button type="button" onClick={saveDefault} disabled={busy || value === null || value === saved}
          className="border border-amber-400 text-amber-800 hover:bg-amber-50 text-base px-3 py-1.5 rounded-lg disabled:opacity-40">
          {busy ? '儲存中…' : '存成精舍預設'}
        </button>
        <span className="text-sm text-gray-500">{saved === null ? '還沒有精舍預設' : `目前精舍預設：${minutesText(saved)}`}</span>
      </div>
      {bad && <p className="text-base text-red-600">小時請填 0～23，分請填 0～59。</p>}
      {note && <p className={`text-base ${note.ok ? 'text-green-700' : 'text-red-600'}`}>{note.text}</p>}
      <p className="text-sm text-gray-500">沒有搭精舍車的人，出發時間＝抵寺時間往前推車程。例如車程 2 小時 30 分、09:00 抵寺，就帶出 06:30 出發。</p>
    </div>
  )
}
