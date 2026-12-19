import { useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { AmountInput } from '@/components/AmountInput'
import { useAuth } from '@/contexts/AuthContext'
import { useData, firestoreErrorMessage } from '@/contexts/DataContext'
import { useUi } from '@/contexts/UiContext'
import { addMonths, formatKMonth, isValidISODate, monthKey, todayKST } from '@/lib/date'
import { formatKRW, parseAmount, withCommas } from '@/lib/format'
import { newId } from '@/lib/utils'
import type { LedgerEntry } from '@/lib/types'

function EntryEditor({ month, entry, onDone }: { month: string; entry?: LedgerEntry; onDone?: () => void }) {
  const { saveLedgerEntry } = useData()
  const { toast } = useUi()
  const [date, setDate] = useState(entry?.date ?? (monthKey(todayKST()) === month ? todayKST() : `${month}-01`))
  const [description, setDescription] = useState(entry?.description ?? '')
  const [amount, setAmount] = useState(entry ? withCommas(entry.amount) : '')
  const [id, setId] = useState(() => entry?.id ?? newId('ledger_'))
  const [busy, setBusy] = useState(false)
  const formId = `form-${id}`

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const value = parseAmount(amount)
    if (!isValidISODate(date) || monthKey(date) !== month || !description.trim() || value === null || !Number.isSafeInteger(value)) {
      toast('선택한 월의 날짜, 내역, 금액을 입력하세요.', 'error')
      return
    }
    setBusy(true)
    try {
      await saveLedgerEntry({ id, date, description: description.trim(), amount: value })
      if (entry) onDone?.()
      else {
        setDescription('')
        setAmount('')
        setId(newId('ledger_'))
      }
      toast('가계부를 저장했습니다.')
    } catch (e) {
      toast(`저장 실패: ${firestoreErrorMessage(e)}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <tr className="bg-muted/30 [&>td]:border [&>td]:p-1">
      <td>
        <form id={formId} onSubmit={save} />
        <Input form={formId} type="date" aria-label="날짜" value={date} disabled={busy} onChange={(e) => setDate(e.target.value)} required />
      </td>
      <td><Input form={formId} aria-label="내역" placeholder="내역 입력" value={description} maxLength={500} disabled={busy} onChange={(e) => setDescription(e.target.value)} required /></td>
      <td><AmountInput form={formId} aria-label="금액" placeholder="0" value={amount} onChange={setAmount} allowNegative disabled={busy} required /></td>
      <td>
        <div className="flex justify-center gap-1">
          <Button form={formId} type="submit" size="sm" disabled={busy}>{entry ? <Check /> : <Plus />} 저장</Button>
          {entry && <Button variant="ghost" size="icon" aria-label="취소" disabled={busy} onClick={onDone}><X /></Button>}
        </div>
      </td>
    </tr>
  )
}

export default function LedgerPage() {
  const { ledgerEntries, deleteLedgerEntry } = useData()
  const { canEdit } = useAuth()
  const { confirm, toast } = useUi()
  const [month, setMonth] = useState(monthKey(todayKST()))
  const [editing, setEditing] = useState<string | null>(null)
  const rows = ledgerEntries.filter((entry) => monthKey(entry.date) === month).sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt ?? 0) - (b.createdAt ?? 0))
  const total = rows.reduce((sum, entry) => sum + entry.amount, 0)

  const changeMonth = (next: string) => {
    if (!isValidISODate(`${next}-01`)) return
    setMonth(next)
    setEditing(null)
  }
  const remove = async (entry: LedgerEntry) => {
    if (!(await confirm({ title: '가계부 기록을 삭제할까요?', description: `${entry.date} · ${entry.description} · ${formatKRW(entry.amount)}`, confirmText: '삭제', destructive: true }))) return
    try {
      await deleteLedgerEntry(entry.id)
      toast('삭제했습니다.')
    } catch (e) {
      toast(`삭제 실패: ${firestoreErrorMessage(e)}`, 'error')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">월별 가계부</h1>
        <p className="mt-1 text-sm text-muted-foreground">날짜, 내역, 금액을 입력하고 저장하세요.</p>
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" aria-label="이전 달" onClick={() => changeMonth(monthKey(addMonths(`${month}-01`, -1)))}><ChevronLeft /></Button>
            <Input type="month" aria-label="조회 월" value={month} onChange={(e) => changeMonth(e.target.value)} className="w-40" />
            <Button variant="outline" size="icon" aria-label="다음 달" onClick={() => changeMonth(monthKey(addMonths(`${month}-01`, 1)))}><ChevronRight /></Button>
            <Button variant="ghost" size="sm" onClick={() => changeMonth(monthKey(todayKST()))}>이번 달</Button>
          </div>
          <span className="text-sm text-muted-foreground">{formatKMonth(month)} · {rows.length}건</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-sm">
            <thead className="bg-muted text-muted-foreground">
              <tr className="[&>th]:border [&>th]:px-3 [&>th]:py-2.5">
                <th className="w-40 text-left">날짜</th>
                <th className="text-left">내역</th>
                <th className="w-40 text-right">금액 (원)</th>
                {canEdit && <th className="w-28">관리</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => editing === entry.id && canEdit ? (
                <EntryEditor key={entry.id} month={month} entry={entry} onDone={() => setEditing(null)} />
              ) : (
                <tr key={entry.id} className="hover:bg-muted/30 [&>td]:border [&>td]:px-3 [&>td]:py-2">
                  <td className="whitespace-nowrap tabular">{entry.date}</td>
                  <td className="break-words">{entry.description}</td>
                  <td className="text-right font-medium tabular">{withCommas(entry.amount)}</td>
                  {canEdit && <td><div className="flex justify-center">
                    <Button variant="ghost" size="icon" aria-label="수정" onClick={() => setEditing(entry.id)}><Pencil /></Button>
                    <Button variant="ghost" size="icon" aria-label="삭제" onClick={() => remove(entry)}><Trash2 /></Button>
                  </div></td>}
                </tr>
              ))}
              {canEdit && <EntryEditor key={`new-${month}`} month={month} />}
              {!canEdit && rows.length === 0 && <tr><td colSpan={3} className="p-8 text-center text-muted-foreground">이 달의 기록이 없습니다.</td></tr>}
            </tbody>
            <tfoot className="bg-muted font-bold">
              <tr className="[&>td]:border [&>td]:px-3 [&>td]:py-3">
                <td colSpan={2}>월 합계</td>
                <td className="text-right tabular">{formatKRW(total)}</td>
                {canEdit && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  )
}
