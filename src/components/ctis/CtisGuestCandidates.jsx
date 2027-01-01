// CTIS 需手動報名清單的「可能是誰」欄：列出學員管理裡同名的人，按「就是他」開確認視窗。
// 候選怎麼找、怎麼排在 src/lib/ctis/ctisGuestMatch.js，這裡只管畫面。
import { PHONE_MATCH } from '../../lib/ctis/ctisGuestMatch'
import { formatPhone } from '../../lib/styledXlsx/format'

function PhoneLine({ c }) {
  if (c.phoneMatch === PHONE_MATCH.SAME) return <p className="text-sm font-semibold text-green-700">電話相同</p>
  if (c.phoneMatch === PHONE_MATCH.DIFFERENT) {
    return <p className="text-sm font-semibold text-red-700">電話不同（{c.phone}），可能只是同名</p>
  }
  return <p className="text-sm text-gray-600">{c.phone ? `電話 ${c.phone}，這次報名沒留電話` : '學員資料沒有電話，無法比對'}</p>
}

/** 一位訪客的候選清單 */
export default function CtisGuestCandidates({ candidates, loading, failed, disabled, onPick }) {
  if (loading) return <p className="text-gray-500">正在找同名的人…</p>
  if (failed) return <p className="text-red-600">讀取學員資料失敗，請重新整理，或自己填學編</p>
  if (!candidates?.length) return <p className="text-gray-600">系統裡沒有同名的人，請到 CTIS 查編號</p>
  return (
    <div className="space-y-3">
      {candidates.length > 1 && <p className="text-sm font-semibold text-amber-800">同名有 {candidates.length} 位，請選一位</p>}
      {candidates.map(c => (
        <div key={c.ctisId} className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-gray-800">{c.name}　<span className="font-mono">{c.ctisId}</span></p>
            <PhoneLine c={c} />
            <p className="text-sm text-gray-600">
              {c.classText || '目前沒有上課'}{c.hostName ? `；以前由「${c.hostName}」代報` : ''}
            </p>
            {c.blocked && <p className="text-sm text-red-700">不能選：{c.blocked}</p>}
          </div>
          {!c.blocked && (
            <button disabled={disabled} onClick={() => onPick(c)}
              className={`shrink-0 text-base font-semibold px-4 py-2 rounded-lg disabled:opacity-50 ${c.phoneMatch === PHONE_MATCH.SAME
                ? 'bg-amber-700 hover:bg-amber-800 text-white'
                : 'border border-amber-600 bg-amber-50 text-amber-800 hover:bg-amber-100'}`}>
              就是他
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

/** 按「就是他」後的確認視窗：兩邊資料並排 */
export function ConfirmCandidateModal({ row, candidate: c, hostText, busy, error, onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => !busy && onCancel()}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-5 space-y-4" onClick={e => e.stopPropagation()}>
        <p className="text-lg font-bold text-gray-800">確認是同一個人嗎？</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-base text-gray-800">
          <div className="bg-gray-100 rounded-lg px-4 py-3">
            <p className="text-sm text-gray-600">這次報名的訪客</p>
            <p className="text-lg font-bold">{row.name}</p>
            <p>{formatPhone(row.phone) || '沒有電話'}</p>
            {hostText && <p>{hostText} 代報</p>}
          </div>
          <div className="bg-orange-50 rounded-lg px-4 py-3">
            <p className="text-sm text-orange-800">系統找到的人</p>
            <p className="text-lg font-bold">{c.name}</p>
            <p>
              {c.phone || '沒有電話'}
              {c.phoneMatch === PHONE_MATCH.SAME && '（相同）'}
              {c.phoneMatch === PHONE_MATCH.DIFFERENT && <b className="text-red-700">（不同）</b>}
            </p>
            <p>學編 <span className="font-mono">{c.ctisId}</span></p>
          </div>
        </div>
        <p className="text-base text-gray-600">按「確定」只會在這筆報名記下學編，不會更改學員資料，也不影響代報和排車。</p>
        {error && <p className="text-base text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button disabled={busy} onClick={onCancel}
            className="border border-gray-300 text-gray-600 hover:bg-gray-50 text-base px-4 py-2 rounded-lg disabled:opacity-50">取消</button>
          <button disabled={busy} onClick={onConfirm}
            className="bg-amber-600 hover:bg-amber-700 text-white text-base font-semibold px-5 py-2 rounded-lg disabled:opacity-50">
            {busy ? '處理中…' : '確定'}
          </button>
        </div>
      </div>
    </div>
  )
}
