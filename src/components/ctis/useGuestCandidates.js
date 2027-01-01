// 需手動報名清單：讀學員管理裡與訪客同名的人，算出每位訪客的候選（計算在 ctisGuestMatch.js）。
import { useEffect, useMemo, useState } from 'react'
import { getSameNameStudents } from '../../lib/supabase'
import { buildGuestCandidates, guestNamesToLookup } from '../../lib/ctis/ctisGuestMatch'

export function useGuestCandidates(rows, allRows, registrations) {
  const [state, setState] = useState({ names: null, students: [], failed: false })
  const names = useMemo(() => guestNamesToLookup(rows), [rows])
  const key = names.join('\n')
  // 填完一位後清單變短，剩下的人都查過了，不用重查（避免畫面閃動）
  const ready = names.every(n => state.names?.includes(n))

  useEffect(() => {
    if (ready) return
    let alive = true
    const asked = key.split('\n')
    getSameNameStudents(asked).then(({ students, error }) => {
      if (alive) setState({ names: asked, students, failed: !!error })
    })
    return () => { alive = false }
  }, [key, ready])

  const candidates = useMemo(
    () => buildGuestCandidates(rows, state.students, { allRows, registrations }),
    [rows, state.students, allRows, registrations],
  )
  return { candidates, loading: !ready, failed: state.failed }
}
