// 需手動報名清單的「自己填 CTIS 學編」：平常是按鈕，按了出現輸入格；alwaysOpen（系統找不到同名的人）直接顯示輸入格。
import { useState } from 'react'
import { toHalfWidth, normalizeCtisIdInput } from '../../lib/ctis/ctisPreview'

/** onSubmit(value) 回傳錯誤文字；沒有錯誤回 null */
export default function CtisIdEntry({ name, alwaysOpen, busy, onSubmit }) {
  const [opened, setOpened] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')

  async function submit() {
    const { value, error: bad } = normalizeCtisIdInput(input)
    setError(bad || '')
    if (!bad) setError((await onSubmit(value)) || '')
  }

  if (!opened && !alwaysOpen) {
    return (
      <button disabled={busy} onClick={() => setOpened(true)}
        className="border border-amber-300 text-amber-800 hover:bg-amber-50 text-base px-3 py-1.5 rounded-lg disabled:opacity-50">
        填入 CTIS 學編
      </button>
    )
  }
  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <input
          autoFocus={opened}
          type="text"
          value={input}
          aria-label={`${name || ''}的 CTIS 學編`}
          placeholder="輸入學編"
          onChange={e => {
            const v = toHalfWidth(e.target.value).toUpperCase()
            setInput(v)
            setError(v.trim() ? (normalizeCtisIdInput(v).error || '') : '')
          }}
          onKeyDown={e => { if (e.key === 'Enter' && !busy) submit() }}
          className="w-40 border border-gray-300 rounded-lg px-2 py-1.5 text-base font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
        />
        <button disabled={busy || !input.trim()} onClick={submit}
          className="bg-amber-600 hover:bg-amber-700 text-white text-base px-3 py-1.5 rounded-lg disabled:opacity-40">
          {busy ? '…' : '確定'}
        </button>
        {!alwaysOpen && (
          <button disabled={busy} onClick={() => { setOpened(false); setInput(''); setError('') }}
            className="border border-gray-300 text-gray-600 text-base px-3 py-1.5 rounded-lg">取消</button>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
