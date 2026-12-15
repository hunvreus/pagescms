import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { useId, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { leaveSharedProject } from '#/client/api/account'
import { queryKeys } from '#/client/queries/keys'
import { sharedProjectsQueryOptions } from '#/client/queries/session'
import { LoadError } from '#/components/operation-error'
import { TableCell, TableErrorRow, TableRow } from '#/components/ui/table'
import {
  AccountAccessTable,
  accountAccessCellClassName,
} from './account-access-table'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#/components/ui/alert-dialog'
import { Button } from '#/components/ui/button'
import {
  Avatar,
  AvatarImage,
  GradientAvatarFallback,
} from '#/components/ui/avatar'
import { Skeleton } from '#/components/ui/skeleton'
import { Spinner } from '#/components/ui/spinner'
import { forgetRecentRepository } from '#/features/dashboard/recent-repositories'
import { accountIsActive } from '#/features/pending-writes/account-operation'
import { notifyError } from '#/lib/notifications'
import type { SharedProject } from '#/server/collaborators/shared-projects'

export function SharedProjects({ accountId = '' }: { accountId?: string }) {
  const { t: _t } = useUiMessages()
  const heading = useRef<HTMLHeadingElement>(null)
  const projects = useQuery(sharedProjectsQueryOptions(accountId))
  const loadError = _t({ message: 'Could not load shared projects.' })

  return (
    <section id="shared-projects" className="scroll-mt-6 space-y-3">
      <h2
        id="shared-projects-title"
        ref={heading}
        tabIndex={-1}
        className="flex min-h-8 items-center text-base font-medium"
      >
        <UiTrans>Shared projects</UiTrans>
      </h2>
      <LoadError
        error={projects.data?.length ? projects.error : null}
        message={loadError}
        stale
        retrying={projects.isFetching}
        onRetry={() => void projects.refetch()}
      />
      <AccountAccessTable
        labelId="shared-projects-title"
        detail={<UiTrans>Repository</UiTrans>}
        rows={projects.data ?? []}
      >
        {(visibleProjects) =>
          projects.isPending ? (
            <TableRow aria-busy="true" className="hover:bg-transparent">
              <TableCell className={accountAccessCellClassName}>
                <div
                  className="flex items-center gap-2"
                  role="status"
                  aria-label={_t({ message: 'Loading shared projects' })}
                >
                  <Skeleton className="size-5 shrink-0 rounded" />
                  <Skeleton className="h-4 w-24 max-w-full" />
                </div>
              </TableCell>
              <TableCell className={accountAccessCellClassName}>
                <Skeleton className="h-4 w-24 max-w-full" />
              </TableCell>
              <TableCell className={accountAccessCellClassName}>
                <Skeleton className="ml-auto h-6 w-12" />
              </TableCell>
            </TableRow>
          ) : visibleProjects.length ? (
            visibleProjects.map((project) => (
              <SharedProjectRow
                key={project.id}
                accountId={accountId}
                project={project}
                focusHeading={() => heading.current?.focus()}
              />
            ))
          ) : projects.error ? (
            <TableErrorRow
              colSpan={3}
              message={loadError}
              onRetry={() => void projects.refetch()}
              retrying={projects.isFetching}
            />
          ) : (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={3}
                className="text-center text-muted-foreground"
              >
                <UiTrans>No shared projects.</UiTrans>
              </TableCell>
            </TableRow>
          )
        }
      </AccountAccessTable>
    </section>
  )
}

function SharedProjectRow({
  accountId,
  project,
  focusHeading,
}: {
  accountId: string
  project: SharedProject
  focusHeading: () => void
}) {
  const { t: _t } = useUiMessages()
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const left = useRef(false)
  const nameId = useId()
  const name = `${project.owner}/${project.repo}`
  const active = accountIsActive(client, accountId)
  const queryKey = sharedProjectsQueryOptions(accountId).queryKey
  const leave = useMutation({
    mutationFn: () => leaveSharedProject({ accountId, id: project.id }),
    onError: (error) =>
      notifyError(error, _t({ message: 'Could not leave the project.' }), {
        account: accountId,
      }),
    onSuccess: async () => {
      if (!active()) return
      await client.cancelQueries({ queryKey })
      if (!active()) return
      left.current = true
      setOpen(false)
      forgetRecentRepository(accountId, project.repoId)
      client.removeQueries({ queryKey: queryKeys.repository(project) })
      client.removeQueries({
        queryKey: queryKeys.repository({
          owner: project.owner,
          repo: project.repo,
        }),
      })
      client.setQueryData<SharedProject[]>(queryKey, (projects) =>
        projects?.filter(({ id }) => id !== project.id),
      )
      void client.invalidateQueries({ queryKey: queryKeys.dashboard() })
      void client.invalidateQueries({ queryKey: queryKeys.repositories() })
    },
  })

  return (
    <TableRow>
      <TableCell className={accountAccessCellClassName}>
        <div className="flex min-w-0 items-center gap-2">
          <Avatar aria-hidden="true" shape="squircle" className="size-5">
            <AvatarImage
              alt=""
              src={`https://github.com/${encodeURIComponent(project.owner)}.png?size=48`}
            />
            <GradientAvatarFallback
              identity={project.owner}
              initials={project.owner.slice(0, 2).toUpperCase()}
            />
          </Avatar>
          <span
            id={`${nameId}-owner`}
            className="truncate font-medium"
            title={project.owner}
          >
            {project.owner}
          </span>
        </div>
      </TableCell>
      <TableCell
        id={`${nameId}-repo`}
        className={`${accountAccessCellClassName} truncate`}
        title={name}
      >
        {project.repo}
      </TableCell>
      <TableCell className={`${accountAccessCellClassName} text-right`}>
        <AlertDialog
          open={open}
          onOpenChange={(value) => {
            if (!leave.isPending) setOpen(value)
          }}
        >
          <AlertDialogTrigger asChild>
            <Button
              aria-describedby={`${nameId}-owner ${nameId}-repo`}
              className="max-w-full"
              size="xs"
              variant="outline"
            >
              <span className="truncate">
                <UiTrans>Leave</UiTrans>
              </span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent
            onCloseAutoFocus={(event) => {
              if (!left.current) return
              event.preventDefault()
              focusHeading()
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle className="break-all">
                <UiTrans>Leave {name}?</UiTrans>
              </AlertDialogTitle>
              <AlertDialogDescription>
                <UiTrans>
                  Leaving removes your collaborator access. You’ll need a new
                  invitation to rejoin.
                </UiTrans>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={leave.isPending}>
                <UiTrans>Cancel</UiTrans>
              </AlertDialogCancel>
              <Button
                type="button"
                variant="destructive"
                disabled={leave.isPending}
                aria-busy={leave.isPending}
                onClick={() => leave.mutate()}
              >
                <UiTrans>Leave project</UiTrans>
                {leave.isPending ? <Spinner data-icon="inline-end" /> : null}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </TableCell>
    </TableRow>
  )
}
