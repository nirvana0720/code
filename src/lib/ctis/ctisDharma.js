// 職責：CTIS「法名」欄的對應。2027-01 以前系統沒有法名，活動設定與欄位記憶裡存的都是「留空」，
// 讀出來時一律改成帶入學員的法名（沒有法名的人仍是空白；真的整欄都不要填，請選「師父填」並留白）。

import { normalizeHeader } from './ctisHeader'

export const DHARMA_HEADER = '法名'
export const DHARMA_MAPPING = { kind: 'student', source: 'dharma_name' }

export const upgradeDharmaColumns = columns => (columns || []).map(c => (
  c?.mapping?.kind === 'blank' && normalizeHeader(c.header).norm === DHARMA_HEADER ? { ...c, mapping: { ...DHARMA_MAPPING } } : c
))

export const upgradeDharmaMemory = rows => (rows || []).map(r => (
  r.norm_header === DHARMA_HEADER && r.mapping?.kind === 'blank' ? { ...r, mapping: { ...DHARMA_MAPPING } } : r
))
