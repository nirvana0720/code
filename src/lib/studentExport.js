// 職責：學員管理「匯出名單」Excel。第 1 列的欄位名稱不能改，這份檔案要能再匯入系統。
import { dataSheet } from './styledXlsx/table'
import { downloadXlsx } from './styledXlsx/writer'
import { formatPhone } from './styledXlsx/format'

const COLUMNS = [
  { header: '學員編號', width: 18 }, { header: '姓名', width: 18, left: true }, { header: '班級', width: 24, left: true },
  { header: '組別', width: 14 }, { header: '電話', width: 21 },
]

/** 只列在籍學員；屬於多班的人一班一列 */
export function buildStudentSheet(students) {
  const active = students.filter(s => s.active !== false)
    .sort((a, b) => String(a.student_id).localeCompare(String(b.student_id)))
  const data = active.flatMap(s => {
    const classes = s.student_classes?.length ? s.student_classes : [{}]
    return classes.map(c => [String(s.student_id), s.name, c.class_name || '', c.group_name || '', formatPhone(s.phone)])
  })
  return dataSheet({ name: '學員主檔', columns: COLUMNS, data, landscape: false, freezeCols: 0 })
}

export function downloadStudentList(students, today = new Date()) {
  const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`
  downloadXlsx([buildStudentSheet(students)], `學員主檔_匯出_${ymd}.xlsx`)
}
