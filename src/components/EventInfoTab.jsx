// 活動設定分頁：頂部儲存列＋各設定區塊（區塊內容在 src/components/eventSettings/）。
import { useState } from 'react'
import { useAuth } from '../lib/auth'
import EventArchiveSection from './events/EventArchiveSection'
import CopyEventModal from './events/CopyEventModal'
import { BasicFields } from './eventSettings/BasicSection'
import { DharmaFields, SessionPanels } from './eventSettings/DharmaSection'
import { MultiDayTransport, TransportOptions } from './eventSettings/TransportSection'
import { ChoreFields } from './eventSettings/ChoreSection'
import { RegistrationModeField, ApprovalField, LockControls, VolunteerOpenOption } from './eventSettings/RegistrationSection'
import { TargetFields } from './eventSettings/TargetSection'
import { IntroPageFields } from './eventSettings/IntroPageSection'
import { VolunteerAccessFields } from './eventSettings/VolunteerAccessSection'


export default function EventInfoTab({ saving, handleSaveInfo, form, setForm, event, setEvent, id, locking, setLocking, setSaveMsg, deleting, handleDeleteEvent, registrations, volunteers, eventVolunteerIds, setEventVolunteerIds, sessions, setSessions, setSessionTab }) {
  const [donorFlagNote, setDonorFlagNote] = useState('') // 切換活動類型時自動取消勾選的提醒
  const { isAdmin } = useAuth()
  const [copyOpen, setCopyOpen] = useState(false)
  return (
<>
    {copyOpen && <CopyEventModal sourceEvent={event} onClose={() => setCopyOpen(false)} />}
    {/* 頂部儲存列（藍色主按鈕，提升優先級） */}
    <div className="sticky top-0 z-10 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 mb-4 flex items-center justify-between gap-3 shadow-sm">
      <div className="text-sm text-blue-800 min-w-0">
        <p className="font-semibold">活動設定</p>
        <p className="text-xs text-blue-600/80 truncate">修改任一欄位後請按右側按鈕儲存</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
      {/* 複製成新年度活動（定期活動有自己的定期範本，不顯示） */}
      {isAdmin && !event?.is_recurring && (
        <button
          type="button"
          onClick={() => setCopyOpen(true)}
          className="shrink-0 bg-white border border-blue-300 text-blue-700 hover:bg-blue-100 text-sm font-medium px-3 py-2.5 rounded-lg transition-colors"
        >
          📋 複製成新年度活動
        </button>
      )}
      <button
        type="submit"
        form="event-info-form"
        disabled={saving}
        className="shrink-0 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors disabled:opacity-50 shadow"
      >
        {saving ? '儲存中…' : '💾 儲存設定'}
      </button>
      </div>
    </div>

    <form id="event-info-form" onSubmit={handleSaveInfo} className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <BasicFields form={form} setForm={setForm} setDonorFlagNote={setDonorFlagNote} />
        <DharmaFields form={form} setForm={setForm} donorFlagNote={donorFlagNote} />
        <MultiDayTransport form={form} setForm={setForm} />
        <ChoreFields form={form} setForm={setForm} />
        <TransportOptions form={form} setForm={setForm} />
        <RegistrationModeField form={form} setForm={setForm} />
        <TargetFields form={form} setForm={setForm} event={event} id={id} />
        <ApprovalField form={form} setForm={setForm} />
        <IntroPageFields form={form} setForm={setForm} event={event} />
      </div>
      {/* （原本底部的儲存按鈕已移至頁面頂部 sticky bar） */}
    </form>

    <SessionPanels form={form} event={event} setSessions={setSessions} setSessionTab={setSessionTab} />

    <LockControls form={form} setForm={setForm} event={event} setEvent={setEvent} id={id} locking={locking} setLocking={setLocking} setSaveMsg={setSaveMsg} />

    <VolunteerOpenOption form={form} setForm={setForm} event={event} />

    <VolunteerAccessFields volunteers={volunteers} eventVolunteerIds={eventVolunteerIds} setEventVolunteerIds={setEventVolunteerIds} />

    {/* 封存活動／取消封存／永久刪除（只有 0 筆報名才可永久刪除） */}
    <EventArchiveSection
      event={event}
      setEvent={setEvent}
      setForm={setForm}
      setSaveMsg={setSaveMsg}
      registrationCount={registrations.length}
      deleting={deleting}
      handleDeleteEvent={handleDeleteEvent}
    />
    </>
  )
}
