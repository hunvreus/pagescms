import { memo } from 'react'
import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { HugeiconsIcon } from '@hugeicons/react'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import ArrowUpRight from '@hugeicons/core-free-icons/ArrowUpRight01Icon'
import EllipsisVertical from '@hugeicons/core-free-icons/EllipsisVerticalIcon'
import File from '@hugeicons/core-free-icons/File02Icon'
import Folder from '@hugeicons/core-free-icons/Folder02Icon'

import { MediaThumbnail } from '#/components/media-thumbnail'
import { useRepositoryGitHubLink } from '#/hooks/use-repository-github-link'
import { Checkbox } from '#/components/ui/checkbox'
import { Button } from '#/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { TableCell, TableRow } from '#/components/ui/table'
import { cn } from 'cn'

import { formatMediaSize, isImageMedia } from './media-model'

import type { MediaCoordinates } from './media-browser'
import type { MediaEntry, MediaView } from './media-model'

export interface MediaEntryProps {
  coordinates: MediaCoordinates
  entry: MediaEntry
  provider?: string
  /** Pending operation label; pending entries cannot be opened, selected or changed. */
  pending?: string
  selected: boolean
  selectable?: boolean
  canMove: boolean
  dragBlocked?: boolean
  tooLargeToMove?: boolean
  canRename: boolean
  canDelete: boolean
  source?: string
  onNavigate: (path: string) => void
  onSelect?: (path: string, shiftKey: boolean) => void
  onMove: (entry: MediaEntry) => void
  onRename: (entry: MediaEntry) => void
  onDelete: (entry: MediaEntry) => void
}

function githubUrl(coordinates: MediaCoordinates, path: string) {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return `https://github.com/${encodeURIComponent(coordinates.owner)}/${encodeURIComponent(coordinates.repo)}/blob/${encodeURIComponent(coordinates.branch)}/${encoded}`
}

// Files drag onto folders; one node registers both roles.
function useMediaDnd(entry: MediaEntry, canMove: boolean) {
  const canDrag = canMove && entry.type === 'file' && Boolean(entry.sha)
  const draggable = useDraggable({
    id: entry.path,
    data: { entry },
    disabled: !canDrag,
  })
  const droppable = useDroppable({
    id: entry.path,
    data: { destination: entry.path },
    disabled: !canMove || entry.type !== 'dir',
  })
  return {
    canDrag,
    isDragging: draggable.isDragging,
    isOver: droppable.isOver,
    listeners: canDrag ? draggable.listeners : undefined,
    setNodeRef: (node: HTMLElement | null) => {
      draggable.setNodeRef(node)
      droppable.setNodeRef(node)
    },
  }
}

function EntryPreview({
  coordinates,
  entry,
  source,
  className,
  variant = 'list',
}: {
  coordinates: MediaCoordinates
  entry: MediaEntry
  source?: string | null
  className?: string
  variant?: MediaView
}) {
  if (entry.type === 'file' && isImageMedia(entry.path))
    return (
      <MediaThumbnail
        {...coordinates}
        repositorySource={coordinates.source}
        className={className}
        revision={entry.sha}
        initialLease={entry.delivery}
        variant={variant === 'grid' ? 'card' : 'thumbnail'}
        path={entry.path}
        source={source}
      />
    )
  const Icon = entry.type === 'dir' ? Folder : File
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center', className)}
    >
      <HugeiconsIcon
        aria-hidden="true"
        icon={Icon}
        strokeWidth={variant === 'grid' ? 2 : undefined}
        className={cn(
          variant === 'grid' && 'text-muted-foreground',
          variant === 'grid'
            ? 'size-[clamp(4.5rem,8vw,6rem)] [&>*]:[vector-effect:non-scaling-stroke]'
            : 'size-4',
        )}
      />
    </span>
  )
}

function EntryActions({
  coordinates,
  provider,
  entry,
  canDelete,
  canMove,
  canRename,
  tooLargeToMove,
  onMove,
  onRename,
  onDelete,
}: Pick<
  MediaEntryProps,
  | 'coordinates'
  | 'provider'
  | 'entry'
  | 'canDelete'
  | 'canRename'
  | 'tooLargeToMove'
  | 'canMove'
  | 'onMove'
  | 'onRename'
  | 'onDelete'
>) {
  const { t: _t } = useUiMessages()

  const canViewGitHub = useRepositoryGitHubLink() && provider === 'github'
  if (entry.type !== 'file') return null
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={_t({ message: `Actions for ${entry.name}` })}
          size="icon-sm"
          variant="ghost"
        >
          <HugeiconsIcon aria-hidden="true" icon={EllipsisVertical} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-max min-w-32 max-w-[calc(100vw-2rem)]"
      >
        {canViewGitHub ? (
          <DropdownMenuItem asChild>
            <a
              className="whitespace-nowrap"
              href={githubUrl(coordinates, entry.path)}
              rel="noreferrer"
              target="_blank"
            >
              <UiTrans>View on GitHub</UiTrans>{' '}
              <HugeiconsIcon
                aria-hidden="true"
                icon={ArrowUpRight}
                className="ml-auto opacity-50"
              />
            </a>
          </DropdownMenuItem>
        ) : null}
        {canViewGitHub && (canRename || canMove || canDelete) ? (
          <DropdownMenuSeparator />
        ) : null}
        {canRename ? (
          <DropdownMenuItem
            disabled={tooLargeToMove}
            onSelect={() => onRename(entry)}
          >
            <UiTrans>Rename</UiTrans>
          </DropdownMenuItem>
        ) : null}
        {canMove && entry.sha ? (
          <DropdownMenuItem
            disabled={tooLargeToMove}
            onSelect={() => onMove(entry)}
          >
            <UiTrans>Move to…</UiTrans>
          </DropdownMenuItem>
        ) : null}
        {tooLargeToMove && (canRename || canMove) && (
          <p className="px-2 py-1 text-xs text-muted-foreground">
            <UiTrans>This file is too large to rename or move.</UiTrans>
          </p>
        )}
        {canDelete ? (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => onDelete(entry)}
          >
            <UiTrans>Delete</UiTrans>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const mediaCheckboxClassName =
  'cursor-pointer border-muted-foreground/50 after:-inset-2 [--primary:var(--color-emerald-600)] [--primary-foreground:white]'

function FileCheckbox({
  entry,
  selected,
  onSelect,
}: Pick<MediaEntryProps, 'entry' | 'selected' | 'onSelect'>) {
  return (
    <Checkbox
      aria-label={entry.name}
      checked={selected}
      disabled={!onSelect}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => onSelect?.(entry.path, event.shiftKey)}
      className={mediaCheckboxClassName}
    />
  )
}

export const MediaGridEntry = memo(function GridEntry({
  coordinates,
  provider,
  entry,
  pending,
  selected,
  selectable,
  dragBlocked,
  canMove,
  canRename,
  tooLargeToMove,
  canDelete,
  source,
  onNavigate,
  onSelect,
  onMove,
  onRename,
  onDelete,
}: MediaEntryProps) {
  const dnd = useMediaDnd(
    entry,
    canMove && !dragBlocked && !pending && !tooLargeToMove,
  )
  const select = pending ? undefined : onSelect
  return (
    <div
      data-media-path={entry.path}
      data-dragging={dnd.isDragging || undefined}
      data-drop-active={dnd.isOver || undefined}
      ref={dnd.setNodeRef}
      className={cn(
        dnd.canDrag && 'cursor-grab',
        dnd.isDragging && 'cursor-grabbing',
        dnd.isOver && 'rounded-lg bg-ring/10 ring-2 ring-ring',
      )}
      {...dnd.listeners}
    >
      <div
        className={cn(
          'relative rounded-md',
          selected &&
            'before:pointer-events-none before:absolute before:-inset-1.5 before:rounded-xl before:bg-foreground/10 dark:before:bg-foreground/15',
        )}
      >
        {entry.type === 'dir' ? (
          <button
            className={cn(
              'block w-full cursor-pointer rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              !dnd.isOver && 'hover:bg-muted',
            )}
            type="button"
            disabled={Boolean(pending)}
            onClick={() => onNavigate(entry.path)}
          >
            <EntryPreview
              coordinates={coordinates}
              entry={entry}
              className="aspect-video w-full"
              variant="grid"
            />
            <span className="mt-2 block truncate px-3 text-center text-sm font-medium">
              {entry.name}
            </span>
            <span className="block h-4 text-center text-xs text-muted-foreground">
              {pending}
            </span>
          </button>
        ) : (
          <>
            <div className="relative">
              <EntryPreview
                coordinates={coordinates}
                entry={entry}
                className="aspect-video w-full"
                source={source}
                variant="grid"
              />
              <button
                aria-label={entry.name}
                aria-disabled={!select}
                aria-pressed={selected}
                className={cn(
                  'absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  select && 'cursor-pointer',
                )}
                tabIndex={select ? undefined : -1}
                type="button"
                onClick={(event) => select?.(entry.path, event.shiftKey)}
              />
            </div>
            <div className="relative flex min-w-0 items-center gap-2 pt-2">
              {selectable && (
                <span className="flex h-5 shrink-0 items-center self-start">
                  <FileCheckbox
                    entry={entry}
                    selected={selected}
                    onSelect={select}
                  />
                </span>
              )}
              <button
                aria-disabled={!select}
                aria-pressed={selected}
                className={cn(
                  'min-w-0 flex-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  select && 'cursor-pointer',
                )}
                tabIndex={select ? undefined : -1}
                type="button"
                onClick={(event) => select?.(entry.path, event.shiftKey)}
              >
                <span className="block truncate text-sm font-medium">
                  {entry.name}
                </span>
                <span
                  className={cn(
                    'block truncate text-xs',
                    selected ? 'text-foreground/75' : 'text-muted-foreground',
                  )}
                >
                  {pending ?? formatMediaSize(entry.size)}
                </span>
              </button>
              {!pending ? (
                <EntryActions
                  provider={provider}
                  canDelete={canDelete}
                  canMove={canMove}
                  onMove={onMove}
                  canRename={canRename}
                  tooLargeToMove={tooLargeToMove}
                  coordinates={coordinates}
                  entry={entry}
                  onDelete={onDelete}
                  onRename={onRename}
                />
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  )
})

export const MediaTableRow = memo(function TableRowEntry({
  coordinates,
  provider,
  entry,
  pending,
  selected,
  selectable,
  dragBlocked,
  canMove,
  canRename,
  tooLargeToMove,
  canDelete,
  source,
  onNavigate,
  onSelect,
  onMove,
  onRename,
  onDelete,
}: MediaEntryProps) {
  const dnd = useMediaDnd(
    entry,
    canMove && !dragBlocked && !pending && !tooLargeToMove,
  )
  return (
    <TableRow
      data-media-path={entry.path}
      data-state={selected ? 'selected' : undefined}
      data-drop-active={dnd.isOver || undefined}
      ref={dnd.setNodeRef}
      className={cn(
        entry.type === 'dir' && 'cursor-pointer',
        dnd.canDrag && 'cursor-grab',
        dnd.isDragging && 'cursor-grabbing',
        dnd.isOver && 'bg-ring/10 ring-2 ring-inset ring-ring hover:bg-ring/10',
      )}
      {...dnd.listeners}
    >
      {selectable && (
        <TableCell className="py-0">
          {entry.type === 'file' && (
            <FileCheckbox
              entry={entry}
              selected={selected}
              onSelect={pending ? undefined : onSelect}
            />
          )}
        </TableCell>
      )}
      <TableCell className="py-0">
        <div
          data-media-drag-label
          className="relative flex w-fit min-w-0 max-w-full items-center gap-3"
        >
          <EntryPreview
            coordinates={coordinates}
            entry={entry}
            className="size-8"
            source={source}
          />
          <button
            disabled={Boolean(pending) || (entry.type === 'file' && !onSelect)}
            aria-pressed={entry.type === 'file' ? selected : undefined}
            className={cn(
              'flex min-w-0 items-center gap-3 text-left after:absolute after:inset-0',
              entry.type === 'dir'
                ? 'cursor-pointer'
                : dnd.canDrag
                  ? 'cursor-grab active:cursor-grabbing'
                  : onSelect && 'cursor-pointer',
            )}
            type="button"
            onClick={(event) =>
              entry.type === 'dir'
                ? onNavigate(entry.path)
                : onSelect?.(entry.path, event.shiftKey)
            }
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">{entry.name}</span>
              {entry.type === 'file' && (
                <span
                  aria-hidden="true"
                  data-media-file-size
                  className="block text-xs text-muted-foreground @min-[26rem]/media-list:hidden"
                >
                  {formatMediaSize(entry.size)}
                </span>
              )}
            </span>
            {pending ? (
              <span className="text-xs text-muted-foreground">{pending}</span>
            ) : null}
          </button>
        </div>
      </TableCell>
      <TableCell className="hidden @min-[26rem]/media-list:table-cell">
        {formatMediaSize(entry.size)}
      </TableCell>
      <TableCell className="py-0 text-right">
        <div className="flex h-11 items-center justify-end">
          {!pending ? (
            <EntryActions
              provider={provider}
              canDelete={canDelete}
              canMove={canMove}
              onMove={onMove}
              canRename={canRename}
              tooLargeToMove={tooLargeToMove}
              coordinates={coordinates}
              entry={entry}
              onDelete={onDelete}
              onRename={onRename}
            />
          ) : null}
        </div>
      </TableCell>
    </TableRow>
  )
})
