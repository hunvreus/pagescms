import { Trans as UiTrans } from '@lingui/react/macro'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { TablePager } from '#/components/table-pager'
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'

export const accountAccessCellClassName = 'py-2'
const pageSize = 10

export function AccountAccessTable<T>({
  labelId,
  detail,
  rows,
  children,
}: {
  labelId: string
  detail: ReactNode
  rows: readonly T[]
  children: (rows: readonly T[]) => ReactNode
}) {
  const [requestedPage, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const page = Math.min(requestedPage, pages)
  if (page !== requestedPage) setPage(page)
  const start = (page - 1) * pageSize
  const visibleRows = rows.slice(start, start + pageSize)

  return (
    <>
      <Table
        aria-labelledby={labelId}
        className="table-fixed"
        containerClassName="rounded-xl border bg-card"
      >
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col" className="w-[34%] truncate sm:w-1/2">
              <UiTrans>Account</UiTrans>
            </TableHead>
            <TableHead scope="col" className="truncate">
              {detail}
            </TableHead>
            <TableHead scope="col" className="w-30 sm:w-32">
              <span className="sr-only">
                <UiTrans>Actions</UiTrans>
              </span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{children(visibleRows)}</TableBody>
      </Table>
      <TablePager
        labelId={labelId}
        total={rows.length}
        shown={visibleRows.length}
        pageSize={pageSize}
        page={page}
        pages={pages}
        onPage={setPage}
      />
    </>
  )
}
