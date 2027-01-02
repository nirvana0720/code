// 職責：解析中台「上課紀錄匯入名單」Excel → 學員編號、姓名、組別、法名（從 StudentsPage.jsx 搬出）。只解析，不寫入。
// 欄位用表頭文字找，不寫死欄號；範例列跳過。
import * as XLSX from '@e965/xlsx'

export function parseZhongtaiSheet(workbook, fileName) {
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })

  // Find header row: first row that contains "學員編號"
  let headerIdx = -1
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const row = rows[i]
    if (row.some(cell => String(cell).replace(/\s|\n/g, '').includes('學員編號'))) {
      headerIdx = i
      break
    }
  }
  if (headerIdx === -1) return { students: [], error: '找不到表頭列（含「學員編號」）' }

  const headers = rows[headerIdx].map(c => String(c).replace(/\s|\n/g, ''))

  const colIdx = {
    student_id: headers.findIndex(h => h.includes('學員編號')),
    name:       headers.findIndex(h => h.includes('姓名')),
    dharma:     headers.findIndex(h => h.includes('法名')),
    gender:     headers.findIndex(h => h.includes('性別')),
    group:      headers.findIndex(h => h.includes('組別') && !h.includes('組號')),
  }

  if (colIdx.student_id === -1 || colIdx.name === -1) {
    return { students: [], error: '表頭缺少必要欄位（學員編號/姓名）' }
  }

  const students = []
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i]
    const id   = String(row[colIdx.student_id] ?? '').trim()
    const name = String(row[colIdx.name] ?? '').trim()
    if (!id || !name) continue
    if (name.includes('範例') || name.includes('上傳前請刪除')) continue

    const gender  = colIdx.gender !== -1 ? String(row[colIdx.gender] ?? '').trim() : ''
    const groupRaw = colIdx.group !== -1  ? String(row[colIdx.group] ?? '').trim()  : ''
    let group_name = null
    if (groupRaw && groupRaw !== '0' && gender) {
      group_name = `${gender}${groupRaw}組`
    }

    const dharma_name = colIdx.dharma !== -1 ? String(row[colIdx.dharma] ?? '').trim() : ''

    students.push({ student_id: id, name, group_name, dharma_name })
  }

  return { students, error: null }
}
