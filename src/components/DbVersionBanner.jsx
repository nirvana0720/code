// 職責：師父登入後台時，資料庫版本比網站需要的舊就顯示黃色提醒。義工不查也不顯示。
import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth'
import { getDbVersion } from '../lib/supabase'
import { buildDbVersionMessage } from '../lib/dbVersion'
import { DB_REQUIRED } from '../config/dbRequired'

export default function DbVersionBanner() {
  const { isAdmin, user } = useAuth()
  const userId = user?.id
  const [message, setMessage] = useState(null)

  useEffect(() => {
    if (!isAdmin || !userId) { setMessage(null); return }
    let alive = true
    getDbVersion(userId).then(have => {
      if (alive) setMessage(buildDbVersionMessage(have, DB_REQUIRED))
    })
    return () => { alive = false }
  }, [isAdmin, userId])

  if (!isAdmin || !message) return null
  return (
    <div role="status" className="mb-4 rounded-lg border border-yellow-300 bg-yellow-50 px-4 py-3 text-base leading-relaxed text-yellow-900">
      ⚠ {message}
    </div>
  )
}
