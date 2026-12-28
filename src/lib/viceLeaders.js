// 職責：大車「副領隊」的存取規則（純函式）。
// 副領隊記在這台大車的 car_assignments.note（格式 vice:報名編號,報名編號），不另開資料庫欄位；
// 小車的 note 是司機的報名編號、「其他日期」車的 note 是師父自己填的說明，跟這裡無關。
// 副領隊不寫進 car_leaders：領隊看板上仍是一般成員，不會多出領隊權限。
const PREFIX = 'vice:'

export function viceLeadersToNote(car) {
  const ids = (car.viceLeaders ?? []).filter(id => car.members.includes(id) && !(car.leaders ?? []).includes(id))
  return ids.length ? PREFIX + [...new Set(ids)].join(',') : null
}

export const viceLeadersFromNote = note =>
  String(note ?? '').startsWith(PREFIX) ? note.slice(PREFIX.length).split(',').filter(Boolean) : []

/** 勾選／取消；同一人不會同時是領隊和副領隊 */
export function toggleRole(car, role, regId) {
  const other = role === 'leaders' ? 'viceLeaders' : 'leaders'
  const now = car[role] ?? []
  return {
    ...car,
    [role]: now.includes(regId) ? now.filter(id => id !== regId) : [...now, regId],
    [other]: (car[other] ?? []).filter(id => id !== regId),
  }
}

/** 把人移出這台車（成員、領隊、副領隊一起） */
export const withoutPeople = (car, ids) => {
  const gone = new Set(ids)
  const keep = list => (list ?? []).filter(id => !gone.has(id))
  return { ...car, members: keep(car.members), leaders: keep(car.leaders), viceLeaders: keep(car.viceLeaders) }
}
