import { RepositoryContentTop } from '#/components/repository-content-top'
import { useUploadConflictDialog } from '#/features/media/upload-conflict-dialog'
import {
  useLingui as useUiMessages,
  Trans as UiTrans,
} from '@lingui/react/macro'

import { LoadError } from '#/components/operation-error'
import { accessDenialFrom, userFacingError } from '#/lib/access-denial'
import { HugeiconsIcon } from '@hugeicons/react'
import { Spinner } from '#/components/ui/spinner'
import { repositoryRequest } from '#/lib/repository-identity'
import { Field, FieldLabel } from '#/components/ui/field'
import {
  completeMediaUpload,
  isCopyConflict,
  mediaParent,
  mediaRows,
  patchMedia,
  refreshMedia,
  useMediaJobs,
  useMediaMutation,
} from './media-mutations'
import { accountIsActive } from '#/features/pending-writes/account-operation'
import { authenticationQueryOptions } from '#/client/queries/session'
import { readMediaView, saveMediaView } from './media-view'
import {
  startTransition,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import ChevronDown from '@hugeicons/core-free-icons/ArrowDown01Icon'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import ArrowUp from '@hugeicons/core-free-icons/ArrowUp02Icon'
import FolderPlus from '@hugeicons/core-free-icons/FolderPlusIcon'
import Grid2X2 from '@hugeicons/core-free-icons/Grid2x2Icon'
import List from '@hugeicons/core-free-icons/ListIcon'
import { SearchInput } from '#/components/search-input'
import Upload from '@hugeicons/core-free-icons/Upload01Icon'

import { RepositoryActionButtons } from '#/components/repository-action-buttons'
import { RepositoryPageHeader } from '#/components/repository-page-header'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { MediaIllustration } from '#/components/empty-illustration'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#/components/ui/empty'
import { Input } from '#/components/ui/input'
import { ScrollArea } from '#/components/ui/scroll-area'
import { Skeleton } from '#/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group'
import {
  Table,
  TableBody,
  TableErrorRow,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import {
  createMediaFolder,
  moveMedia,
  removeMedia,
  renameMedia,
} from '#/client/api/media'
import { cn } from 'cn'
import { mediaQueryOptions } from '#/client/queries/content'
import { repositoryQueryOptions } from '#/client/queries/repository'
import { findMediaSchema } from '#/shared/configuration-content'

import { MediaBreadcrumb } from './media-breadcrumb'
import { MediaBrowserSkeleton, mediaGridClassName } from './media-skeleton'
import { useMediaCapacity } from './use-media-capacity'
import { mediaRange, updateMediaPaths } from './media-selection'
import { MediaMoveDialog } from './media-move-dialog'
import { MediaDragOverlay } from './media-drag-overlay'
import { ButtonGroup } from '#/components/ui/button-group'
import { Checkbox } from '#/components/ui/checkbox'
import {
  MediaGridEntry,
  MediaTableRow,
  mediaCheckboxClassName,
} from './media-entry'
import { mediaEntries, parentMediaPath } from './media-model'
import { MediaUploadError, uploadMediaFiles } from './media-upload'

import type { CollisionDetection, DragEndEvent } from '@dnd-kit/core'
import type { MediaEntry, MediaView } from './media-model'
import type { MediaFieldTarget } from './media-upload'
import { parseMediaMaxSize } from '#/lib/media-size'

export interface MediaCoordinates {
  repoId?: string
  source?: string
  owner: string
  repo: string
  branch: string
  name: string
}

export interface MediaBrowserProps {
  coordinates: MediaCoordinates
  path?: string
  onPathChange?: (path: string) => void
  extensions?: string[]
  maxsize?: number
  field?: MediaFieldTarget
  onSelect?: (path: string) => void
  onClearSelection?: (paths?: ReadonlySet<string>) => void
  onFileChanged?: (previous: string, next?: string) => void
  onSelectMany?: (paths: string[]) => void
  selectionLimit?: number
  selected?: string[]
  manage?: boolean
  showBreadcrumb?: boolean
  variant?: 'embedded' | 'page'
  className?: string
}

function confirmedMediaEntry(
  result: { path: string; version: string | null },
  entry?: MediaEntry,
  file?: File,
): MediaEntry {
  return {
    id: result.path,
    type: entry?.type ?? 'file',
    path: result.path,
    name: result.path.split('/').at(-1)!,
    sha: result.version,
    size: file?.size ?? entry?.size ?? null,
    contentType: file?.type ?? entry?.contentType ?? null,
  }
}

const pointerSensorOptions = { activationConstraint: { distance: 8 } }

// A sticky breadcrumb can cover a folder. Only the visible target accepts the drop.
const mediaDropTarget: CollisionDetection = ({
  pointerCoordinates,
  droppableContainers,
}) => {
  if (!pointerCoordinates) return []
  const hit = document.elementFromPoint(
    pointerCoordinates.x,
    pointerCoordinates.y,
  )
  const target = droppableContainers.find(({ node }) =>
    node.current?.contains(hit),
  )
  return target ? [{ id: target.id }] : []
}

function MediaViewControls({
  initialView,
  disabled,
  onChange,
}: {
  initialView: MediaView
  disabled: boolean
  onChange: (view: MediaView) => void
}) {
  const { t: _t } = useUiMessages()
  const [selectedView, setSelectedView] = useState(initialView)
  const itemClassName =
    'text-muted-foreground hover:text-foreground data-[state=off]:hover:bg-transparent data-[state=on]:text-foreground'
  return (
    <ToggleGroup
      aria-label={_t({ message: 'Media view' })}
      spacing={0}
      type="single"
      value={selectedView}
      variant="outline"
      onValueChange={(value) => {
        if (value !== 'grid' && value !== 'list') return
        setSelectedView(value)
        startTransition(() => onChange(value))
        try {
          saveMediaView(value)
        } catch {
          // Keep the selected view for this session when storage is unavailable.
        }
      }}
    >
      <ToggleGroupItem
        aria-label={_t({ message: 'Grid view' })}
        className={itemClassName}
        disabled={disabled}
        value="grid"
      >
        <HugeiconsIcon aria-hidden="true" icon={Grid2X2} />
      </ToggleGroupItem>
      <ToggleGroupItem
        aria-label={_t({ message: 'List view' })}
        className={itemClassName}
        disabled={disabled}
        value="list"
      >
        <HugeiconsIcon aria-hidden="true" icon={List} />
      </ToggleGroupItem>
    </ToggleGroup>
  )
}

export function MediaBrowser({
  coordinates,
  path,
  onPathChange,
  extensions,
  maxsize,
  field,
  onSelect,
  onFileChanged,
  onSelectMany,
  onClearSelection,
  selected = [],
  selectionLimit = 1,
  manage = true,
  showBreadcrumb = true,
  variant = 'embedded',
  className,
}: MediaBrowserProps) {
  const { t: _t, i18n: mediaI18n } = useUiMessages()

  const conflict = useUploadConflictDialog()
  const fieldPrefix = useId()
  const queryClient = useQueryClient()
  const resultsRef = useRef<HTMLDivElement>(null)
  const dialogFilePath = useRef<string | null>(null)
  const [localPath, setLocalPath] = useState(path)
  const currentPath = path ?? localPath
  const query = useQuery({
    ...mediaQueryOptions({ ...coordinates, path: currentPath }),
    placeholderData: keepPreviousData,
  })
  const [search, setSearch] = useState('')
  const [view, setView] = useState<MediaView>(readMediaView)
  const [pagination, setPagination] = useState({ scope: '', page: 0 })
  const operations = useMediaJobs(coordinates)
  const uploadMutation = useMediaMutation<string[]>()
  const folderMutation =
    useMediaMutation<Awaited<ReturnType<typeof createMediaFolder>>>()
  const renameMutation =
    useMediaMutation<Awaited<ReturnType<typeof renameMedia>>>()
  const removalMutation =
    useMediaMutation<Awaited<ReturnType<typeof removeMedia>>>()
  const moveMutation = useMediaMutation<Awaited<ReturnType<typeof moveMedia>>>()
  const mounted = useRef(false)
  const currentView = useRef('')
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const [folderOpen, setFolderOpen] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [renameEntry, setRenameEntry] = useState<MediaEntry | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteFiles, setDeleteFiles] = useState<MediaEntry[]>([])
  const [draggingFiles, setDraggingFiles] = useState(false)
  const fileDragDepth = useRef(0)
  const [moveFiles, setMoveFiles] = useState<MediaEntry[]>([])
  const uploadInputRef = useRef<HTMLInputElement>(null)
  const sensors = useSensors(useSensor(PointerSensor, pointerSensorOptions))
  const data = query.data
  const folderPending = query.isPending || query.isPlaceholderData
  const manifestUnavailable = query.isError && !data
  const repository = queryClient.getQueryData(
    repositoryQueryOptions(coordinates).queryKey,
  )
  const configuredMedia = repository?.configuration?.object
    ? findMediaSchema(repository.configuration.object, coordinates.name)
    : undefined
  let configuredMediaMaxSize: number | undefined
  if (configuredMedia?.maxsize !== undefined) {
    try {
      configuredMediaMaxSize = parseMediaMaxSize(configuredMedia.maxsize)
    } catch {
      configuredMediaMaxSize = undefined
    }
  }
  const effectiveMaxSize =
    maxsize !== undefined && configuredMediaMaxSize !== undefined
      ? Math.min(maxsize, configuredMediaMaxSize)
      : (maxsize ?? configuredMediaMaxSize)
  const configuredLabel =
    typeof configuredMedia?.label === 'string' && configuredMedia.label
      ? configuredMedia.label
      : undefined
  const rootPath =
    data?.media.rootPath ?? configuredMedia?.input ?? currentPath ?? ''
  const mediaDenial = accessDenialFrom(query.error)
  const directoryPath = query.isPlaceholderData
    ? (currentPath ?? rootPath)
    : (data?.media.path ?? currentPath ?? rootPath)
  const libraryLabel =
    data?.media.defaultLabel ||
    (!data && !configuredLabel && coordinates.name === 'default')
      ? _t({ message: 'Media' })
      : (data?.media.label ?? configuredLabel ?? coordinates.name)
  const folder =
    directoryPath === rootPath
      ? libraryLabel
      : directoryPath.split('/').at(-1) || libraryLabel
  currentView.current = JSON.stringify([
    coordinates.source,
    coordinates.repoId,
    coordinates.owner.toLowerCase(),
    coordinates.repo.toLowerCase(),
    coordinates.branch,
    coordinates.name,
    directoryPath,
  ])
  const pendingJobs = useMemo(
    () =>
      operations.jobs
        .filter((item) => item.status === 'pending')
        .flatMap((item) => (item.job ? [item.job] : [])),
    [operations.jobs],
  )
  const uploading = pendingJobs.some(
    (job) => job.kind === 'upload' && job.directory === directoryPath,
  )
  const pending = useMemo(() => {
    const result = new Map<string, string>()
    for (const job of pendingJobs) {
      if (job.kind === 'folder')
        result.set(`__pending__/${job.id}`, _t({ message: 'Creating…' }))
      if (job.kind === 'upload')
        job.files?.forEach((_file, index) => {
          if (!operations.completed[job.id]?.includes(index))
            result.set(
              `__pending__/${job.id}/${index}`,
              _t({ message: 'Uploading…' }),
            )
        })
      if (job.entry)
        result.set(
          job.entry.path,
          job.kind === 'rename'
            ? _t({ message: 'Renaming…' })
            : _t({ message: 'Moving…' }),
        )
    }
    return result
  }, [pendingJobs, operations.completed, mediaI18n])
  const entries = useMemo(
    () =>
      folderPending
        ? []
        : mediaRows(
            data?.entries ?? [],
            pendingJobs,
            directoryPath,
            operations.completed,
          ),
    [
      folderPending,
      data?.entries,
      pendingJobs,
      directoryPath,
      operations.completed,
    ],
  )
  const visible = useMemo(
    () => mediaEntries(entries, { search, extensions, maxsize }),
    [entries, extensions, maxsize, search],
  )
  const pageScope = JSON.stringify([
    directoryPath,
    search,
    extensions,
    maxsize,
    view,
  ])
  const pageCount = Math.max(1, Math.ceil(visible.length / 100))
  const page = Math.min(
    pagination.scope === pageScope ? pagination.page : 0,
    pageCount - 1,
  )
  const first = page * 100 + 1
  const last = Math.min((page + 1) * 100, visible.length)
  const total = visible.length
  const pageEntries = visible.slice(page * 100, (page + 1) * 100)
  const changePage = (next: number) => {
    setPagination({ scope: pageScope, page: next })
    resultsRef.current?.scrollIntoView({ block: 'start' })
  }
  const selecting = Boolean(onSelect || onSelectMany)
  const canCreateDirectory =
    manage && Boolean(data?.media.capabilities.createDirectory)
  const canUpload = manage && Boolean(data?.media.capabilities.upload)
  const canMove =
    manage && Boolean(data?.media.capabilities.move) && !folderPending
  const canRename = manage && Boolean(data?.media.capabilities.rename)
  const canDelete = manage && Boolean(data?.media.capabilities.remove)
  const creatingFolder = pendingJobs.some(
    (job) => job.directory === directoryPath && job.kind === 'folder',
  )
  const renaming = pendingJobs.some(
    (job) => job.entry?.path === renameEntry?.path && job.kind === 'rename',
  )
  const [progress, setProgress] = useState<{
    position: number
    multiple: boolean
  } | null>(null)
  const position = progress?.position ?? 0
  const processing = progress !== null
  const batch = useRef<{
    controller: AbortController
    multiple: boolean
  } | null>(null)
  function closeAction() {
    batch.current?.controller.abort()
    setDeleteFiles([])
    setMoveFiles([])
  }
  const [marked, setMarked] = useState<string[]>([])
  const scope = JSON.stringify([currentView.current, search])
  useEffect(() => {
    setMarked([])
  }, [scope])
  const rangeAnchor = useRef<string | null>(null)
  useEffect(() => {
    rangeAnchor.current = null
  }, [scope, page])
  const markedPaths = new Set(marked)
  const chosen =
    selecting || !marked.length
      ? []
      : visible.filter(
          (entry) =>
            markedPaths.has(entry.path) &&
            entry.type === 'file' &&
            entry.sha &&
            !pending.has(entry.path),
        )
  const selectedPaths = new Set(
    selecting ? selected : chosen.map((entry) => entry.path),
  )
  const selectable = selecting || canMove || canDelete
  const single = selecting && selectionLimit === 1
  const capacity =
    selecting && !single
      ? Math.max(0, selectionLimit - selected.length)
      : Infinity
  const hasCapacity = useMediaCapacity(single ? 1 : capacity)
  const uploadEnabled =
    capacity > 0 &&
    canUpload &&
    !uploading &&
    !folderPending &&
    !progress?.multiple
  const blockedMove = chosen.some(tooLargeToMove)
  const pageFiles = pageEntries.filter(
    (entry) =>
      entry.type === 'file' &&
      (selecting || entry.sha) &&
      !pending.has(entry.path),
  )
  const unselected = pageFiles.filter((file) => !selectedPaths.has(file.path))
  const pageChecked =
    pageFiles.length === unselected.length
      ? false
      : unselected.length === 0
        ? true
        : 'indeterminate'
  function addFiles(paths: string[]) {
    if (selecting) onSelectMany?.(paths)
    else setMarked((current) => [...current, ...paths])
  }
  function removeFiles(paths: Set<string>) {
    if (selecting) onClearSelection?.(paths)
    else
      setMarked((current) => current.filter((filePath) => !paths.has(filePath)))
  }
  function togglePage() {
    rangeAnchor.current = null
    if (pageChecked === true || !capacity) {
      removeFiles(new Set(pageFiles.map((file) => file.path)))
    } else {
      addFiles(unselected.slice(0, capacity).map((file) => file.path))
    }
  }
  function toggleFile(filePath: string, shiftKey: boolean) {
    if (single) return onSelect?.(filePath)
    const paths = pageFiles.map((file) => file.path)
    const start =
      shiftKey && rangeAnchor.current !== null
        ? paths.indexOf(rangeAnchor.current)
        : -1
    const end = paths.indexOf(filePath)
    if (end < 0) return
    const range = mediaRange(paths, start, end, selectedPaths, capacity)
    if (selectedPaths.has(filePath)) {
      rangeAnchor.current = filePath
      removeFiles(new Set(range))
    } else {
      rangeAnchor.current = (start > end ? range[0] : range.at(-1)) ?? null
      addFiles(range)
    }
  }
  const deleteEntry = deleteFiles.at(0)
  const moveEntry = moveFiles.at(0)
  const deleting = processing && !!deleteEntry

  const navigate = useCallback(
    (next: string) => {
      if (batch.current?.multiple) return
      setSearch('')
      setFolderOpen(false)
      setRenameEntry(null)
      setDeleteFiles([])
      setMoveFiles([])
      if (onPathChange) onPathChange(next)
      else setLocalPath(next)
    },
    [onPathChange],
  )

  const openRename = useCallback((entry: MediaEntry) => {
    dialogFilePath.current = entry.path
    setRenameEntry(entry)
    setRenameValue(entry.name)
  }, [])

  const openMove = useCallback((entry: MediaEntry) => {
    dialogFilePath.current = entry.path
    setMoveFiles([entry])
  }, [])

  const openDelete = useCallback((entry: MediaEntry) => {
    dialogFilePath.current = entry.path
    setDeleteFiles([entry])
  }, [])

  function restoreFileFocus(event: Event) {
    const filePath = dialogFilePath.current
    const results = resultsRef.current
    if (!filePath || !results) return
    dialogFilePath.current = null
    event.preventDefault()
    const trigger = results.querySelector<HTMLButtonElement>(
      `[data-media-path="${CSS.escape(filePath)}"] button[aria-haspopup="menu"]`,
    )
    const target = trigger ?? results
    target.focus({ preventScroll: true })
  }

  function sameView(origin: string) {
    return mounted.current && currentView.current === origin
  }
  async function upload(files: FileList | File[]) {
    // The batch lock is synchronous, before React disables the controls.
    if (
      batch.current?.multiple ||
      !uploadEnabled ||
      !files.length ||
      !hasCapacity(files.length)
    )
      return
    const values = Array.from(files)
    const origin = currentView.current
    const account = queryClient.getQueryData(
      authenticationQueryOptions().queryKey,
    )?.user?.id
    if (!account) return
    const active = accountIsActive(queryClient, account)
    const id = crypto.randomUUID()
    try {
      await uploadMutation.run({
        id,
        coordinates,
        kind: 'upload',
        directory: directoryPath,
        paths: [
          directoryPath,
          ...values.map((file) => `${directoryPath}/${file.name}`),
        ],
        files: values,
        run: () =>
          uploadMediaFiles({
            resolveConflict: conflict.resolveConflict,
            directory: data,
            notificationId: id,
            coordinates: repositoryRequest(coordinates),
            extensions,
            maxsize: effectiveMaxSize,
            field,
            isActive: active,
            files: values,
            path: directoryPath,
            onFailed: (_file, index) =>
              completeMediaUpload(queryClient, account, id, index),
            onSkipped: (index) =>
              completeMediaUpload(queryClient, account, id, index),
            onUploaded: (result, file, index) => {
              if (!active()) return
              patchMedia(
                queryClient,
                coordinates,
                [],
                confirmedMediaEntry(result, undefined, file),
              )
              completeMediaUpload(queryClient, account, id, index)
            },
          }),
        confirmed: (paths, isActive) => {
          if (!isActive()) return
          refreshMedia(queryClient, coordinates, [directoryPath])
          if (paths.length && sameView(origin)) {
            if (onSelectMany) onSelectMany(paths)
            else if (onSelect) paths.forEach(onSelect)
          }
        },
      })
    } catch (cause) {
      if (sameView(origin) && active()) {
        if (cause instanceof MediaUploadError && cause.paths.length) {
          if (onSelectMany) onSelectMany(cause.paths)
          else if (onSelect) cause.paths.forEach(onSelect)
        }
      }
      if (active()) refreshMedia(queryClient, coordinates, [directoryPath])
    }
  }
  async function createFolder() {
    const filename = folderName.trim()
    if (!canCreateDirectory || !filename || creatingFolder) return
    const origin = currentView.current
    try {
      await folderMutation.run({
        id: crypto.randomUUID(),
        coordinates,
        kind: 'folder',
        directory: directoryPath,
        filename,
        destination: `${directoryPath}/${filename}`,
        paths: [`${directoryPath}/${filename}`],
        run: () =>
          createMediaFolder({
            ...repositoryRequest(coordinates),
            path: directoryPath,
            folder: filename,
          }),
        confirmed: (result, active) => {
          if (!active()) return
          patchMedia(queryClient, coordinates, [], {
            ...confirmedMediaEntry(result),
            type: 'dir',
          })
          refreshMedia(queryClient, coordinates, [directoryPath])
          if (sameView(origin)) {
            setFolderName('')
            setFolderOpen(false)
          }
        },
      })
    } catch (cause) {
      // The media action boundary reports this failure.
    }
  }
  async function rename() {
    const entry = renameEntry
    const filename = renameValue.trim()
    if (
      !canRename ||
      !entry?.sha ||
      tooLargeToMove(entry) ||
      !filename ||
      renaming
    )
      return
    const origin = currentView.current
    const destination = [mediaParent(entry.path), filename]
      .filter(Boolean)
      .join('/')
    try {
      await renameMutation.run({
        id: crypto.randomUUID(),
        coordinates,
        kind: 'rename',
        directory: directoryPath,
        entry,
        filename,
        destination,
        paths: [entry.path, destination],
        run: () =>
          renameMedia({
            ...repositoryRequest(coordinates),
            path: entry.path,
            sha: entry.sha!,
            filename,
          }),
        confirmed: (result, active) => {
          if (!active()) return
          patchMedia(
            queryClient,
            coordinates,
            [entry.path],
            confirmedMediaEntry(result, entry),
          )
          refreshMedia(queryClient, coordinates, [directoryPath])
          onFileChanged?.(entry.path, result.path)
          if (sameView(origin)) {
            if (rangeAnchor.current === entry.path)
              rangeAnchor.current = result.path
            setMarked((paths) =>
              updateMediaPaths(paths, entry.path, result.path),
            )
          }
          if (sameView(origin) && dialogFilePath.current === entry.path) {
            dialogFilePath.current = result.path
            setRenameEntry(null)
          }
        },
      })
    } catch (cause) {
      if (
        isCopyConflict(cause, { kind: 'rename', destination }) &&
        sameView(origin)
      )
        setRenameEntry((current) => (current === entry ? null : current))
    }
  }
  async function changeFiles(files: MediaEntry[], destination?: string) {
    if (batch.current || !files.length || folderPending) return
    if (
      destination === undefined
        ? !canDelete
        : !canMove ||
          destination === directoryPath ||
          pending.has(destination) ||
          files.some(tooLargeToMove)
    )
      return
    const origin = currentView.current
    const account = queryClient.getQueryData(
      authenticationQueryOptions().queryKey,
    )?.user?.id
    const active = accountIsActive(queryClient, account)
    const notificationId = files.length > 1 ? crypto.randomUUID() : undefined
    const controller = new AbortController()
    let retryInDialog = false
    const multiple = files.length > 1
    batch.current = { controller, multiple }
    try {
      // Serialize branch writes. A failed write leaves that file and the rest selected.
      for (const [index, entry] of files.entries()) {
        if (
          controller.signal.aborted ||
          !sameView(origin) ||
          !active() ||
          !entry.sha ||
          entry.type !== 'file' ||
          pending.has(entry.path)
        )
          break
        setProgress({ position: index + 1, multiple })
        const request = {
          ...repositoryRequest(coordinates),
          path: entry.path,
          sha: entry.sha,
        }
        const job = {
          id: crypto.randomUUID(),
          notificationId,
          coordinates,
          directory: directoryPath,
          entry,
        }
        if (destination === undefined) {
          await removalMutation.run({
            ...job,
            kind: 'delete',
            paths: [entry.path],
            run: () => removeMedia(request),
            confirmed: (_, isActive) => {
              if (!isActive()) return
              patchMedia(queryClient, coordinates, [entry.path])
              onFileChanged?.(entry.path)
            },
          })
        } else {
          const newPath = [destination, entry.name].filter(Boolean).join('/')
          await moveMutation.run({
            ...job,
            kind: 'move',
            destination: newPath,
            paths: [entry.path, newPath],
            run: () => moveMedia({ ...request, destination }),
            confirmed: (result, isActive) => {
              if (!isActive()) return
              onFileChanged?.(entry.path, result.path)
              patchMedia(
                queryClient,
                coordinates,
                [entry.path],
                confirmedMediaEntry(result, entry),
              )
            },
          })
        }
        if (sameView(origin) && active())
          setMarked((current) =>
            current.filter((value) => value !== entry.path),
          )
      }
    } catch (cause) {
      // Keep single-file dialogs open on retryable failures. Bulk retries use
      // the remaining selection, never the original snapshot of the batch.
      retryInDialog =
        files.length === 1 &&
        !isCopyConflict(cause, { kind: 'move', destination })
    } finally {
      batch.current = null
      setProgress(null)
      if (active())
        refreshMedia(
          queryClient,
          coordinates,
          destination === undefined
            ? [directoryPath]
            : [directoryPath, destination],
        )
      if (!retryInDialog && sameView(origin) && !controller.signal.aborted)
        closeAction()
    }
  }

  function dropFile({ active, over }: DragEndEvent) {
    const entry = active.data.current?.entry as MediaEntry | undefined
    const destination = over?.data.current?.destination
    if (entry && typeof destination === 'string')
      void changeFiles(
        !selecting && selectedPaths.has(entry.path) ? chosen : [entry],
        destination,
      )
  }

  function tooLargeToMove(entry: MediaEntry) {
    const limit = data?.media.capabilities.maxMoveBytes
    return (
      entry.type === 'file' &&
      limit !== undefined &&
      entry.size !== null &&
      entry.size > limit
    )
  }

  function entryProps(entry: MediaEntry) {
    return {
      coordinates,
      provider: data?.media.provider,
      entry,
      pending: pending.get(entry.path),
      selected: selectedPaths.has(entry.path),
      selectable,
      tooLargeToMove: tooLargeToMove(entry),
      canMove: canMove && !processing,
      dragBlocked: blockedMove && selectedPaths.has(entry.path),
      canRename: canRename && !processing,
      canDelete: canDelete && !processing,
      onNavigate: navigate,
      onSelect:
        !processing &&
        selectable &&
        (selecting || entry.sha) &&
        (capacity || selectedPaths.has(entry.path))
          ? toggleFile
          : undefined,
      onRename: openRename,
      onMove: openMove,
      onDelete: openDelete,
    }
  }

  const searchControl = (
    <SearchInput
      groupClassName="flex-1 @min-[48rem]/header:w-64 @min-[48rem]/header:flex-none"
      aria-label={_t({ message: 'Search media…' })}
      disabled={folderPending || processing}
      placeholder={_t({ message: 'Search media…' })}
      value={search}
      onChange={(event) => setSearch(event.target.value)}
    />
  )
  const viewControls = (
    <MediaViewControls
      initialView={view}
      disabled={folderPending}
      onChange={setView}
    />
  )
  const selection = selecting ? selected : chosen
  const limited = selecting && !single && Number.isFinite(selectionLimit)
  const selectionLabel = _t({ message: 'Selection' })
  const selectionBusy = processing || folderPending || query.isPlaceholderData
  const pageLabel = _t({ message: 'Select page' })
  const selectionCount = selection.length > 0 && (
    <span aria-live="polite" className="tabular-nums">
      <span className="hidden sm:inline">
        {limited
          ? _t({
              message: `${selection.length} of ${selectionLimit} selected`,
            })
          : _t({ message: `${selection.length} selected` })}
      </span>
      <span className="sm:hidden">
        {limited ? `${selection.length} / ${selectionLimit}` : selection.length}
      </span>
    </span>
  )
  const selectionControls =
    selectable &&
    ((!single && pageFiles.length > 0) || selection.length > 0) ? (
      <ButtonGroup aria-label={selectionLabel} className="shrink-0">
        {!single && (
          <Button
            asChild
            variant="outline"
            className={cn(
              'cursor-pointer px-2 has-disabled:cursor-not-allowed has-disabled:opacity-50',
              !selection.length && 'size-8 p-0',
            )}
          >
            <label htmlFor={`${fieldPrefix}-select-page`} title={pageLabel}>
              <Checkbox
                id={`${fieldPrefix}-select-page`}
                className={mediaCheckboxClassName}
                aria-label={pageLabel}
                checked={pageChecked}
                disabled={
                  selectionBusy ||
                  !pageFiles.length ||
                  (!capacity && !pageChecked)
                }
                onCheckedChange={togglePage}
              />
              {selectionCount}
            </label>
          </Button>
        )}
        {selection.length > 0 && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size={single ? 'default' : 'icon'}
                variant="outline"
                disabled={selectionBusy}
                aria-label={selectionLabel}
                title={selectionLabel}
              >
                {single && selectionCount}
                <HugeiconsIcon
                  aria-hidden="true"
                  icon={ChevronDown}
                  className="size-3.5"
                />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-max min-w-40 max-w-[calc(100vw-2rem)]"
            >
              <DropdownMenuItem
                onSelect={() => {
                  rangeAnchor.current = null
                  if (selecting) onClearSelection?.()
                  else setMarked([])
                }}
              >
                <UiTrans>Clear selection</UiTrans>
              </DropdownMenuItem>
              {chosen.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  {canMove && (
                    <DropdownMenuItem
                      disabled={blockedMove}
                      onSelect={() => setMoveFiles(chosen)}
                    >
                      <UiTrans>Move to…</UiTrans>
                    </DropdownMenuItem>
                  )}
                  {canDelete && (
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setDeleteFiles(chosen)}
                    >
                      <UiTrans>Delete</UiTrans>
                    </DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </ButtonGroup>
    ) : null
  const showPendingManageControls = manage && !data
  const manageControls =
    canCreateDirectory || canUpload || showPendingManageControls ? (
      <>
        {canCreateDirectory || showPendingManageControls ? (
          <Button
            aria-label={_t({ message: 'New folder' })}
            disabled={folderPending || !canCreateDirectory}
            size="icon"
            variant="outline"
            onClick={() => setFolderOpen(true)}
          >
            <HugeiconsIcon aria-hidden="true" icon={FolderPlus} />
          </Button>
        ) : null}
        {canUpload || showPendingManageControls ? (
          <>
            <Button
              aria-label={_t({ message: 'Upload' })}
              className="max-md:size-8 max-md:p-0 max-md:has-data-[icon=inline-start]:pl-0 max-md:has-data-[icon=inline-end]:pr-0"
              aria-busy={uploading}
              disabled={!uploadEnabled}
              onClick={() => uploadInputRef.current?.click()}
            >
              <HugeiconsIcon
                aria-hidden="true"
                icon={Upload}
                className={uploading ? 'max-md:hidden' : undefined}
                data-icon="inline-start"
              />
              <span className="hidden md:inline">
                <UiTrans>Upload</UiTrans>
              </span>
              {uploading ? (
                <Spinner aria-hidden="true" data-icon="inline-end" />
              ) : null}
            </Button>
            <input
              multiple={!selecting || selectionLimit > 1}
              className="sr-only"
              disabled={!uploadEnabled}
              ref={uploadInputRef}
              type="file"
              accept={extensions?.map((value) => `.${value}`).join(',')}
              onChange={(event) => {
                void upload(event.target.files ?? [])
                event.target.value = ''
              }}
            />
          </>
        ) : null}
      </>
    ) : null
  const repositoryActionControls = data ? (
    <RepositoryActionButtons
      actions={data.media.actions}
      disabled={folderPending}
      context={{
        type: 'media',
        name: data.media.name,
        path: data.media.path,
        data: {
          label: data.media.label,
          input: data.media.rootPath,
          output: data.media.output,
        },
      }}
      coordinates={coordinates}
    />
  ) : null
  const tableResults = (
    <Table
      className="table-fixed"
      containerClassName="@container/media-list rounded-xl border bg-card"
    >
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {selectable && <TableHead className="w-8" />}
          <TableHead>
            <UiTrans>Name</UiTrans>
          </TableHead>
          <TableHead className="hidden w-32 @min-[26rem]/media-list:table-cell">
            <UiTrans>Size</UiTrans>
          </TableHead>
          <TableHead className="w-16" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {!visible.length && !query.error ? (
          <TableRow className="hover:bg-transparent">
            <TableCell
              colSpan={selectable ? 4 : 3}
              className="text-center text-muted-foreground"
            >
              {search
                ? _t({ message: 'No matching media.' })
                : _t({ message: 'No media yet.' })}
            </TableCell>
          </TableRow>
        ) : null}
        {pageEntries.map((entry) => (
          <MediaTableRow key={entry.path} {...entryProps(entry)} />
        ))}
        {query.error ? (
          <TableErrorRow
            colSpan={selectable ? 4 : 3}
            message={
              data
                ? _t({
                    message:
                      'Could not refresh media. The displayed results may be out of date.',
                  })
                : _t({ message: 'Could not load media.' })
            }
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        ) : null}
      </TableBody>
    </Table>
  )
  const emptyResults = (
    <Empty className="min-h-64">
      <EmptyHeader>
        {variant === 'page' && !search && !query.error ? (
          <MediaIllustration />
        ) : null}
        <EmptyTitle>
          {search
            ? _t({ message: 'No matching media' })
            : _t({ message: 'No media yet' })}
        </EmptyTitle>
        <EmptyDescription>
          {search
            ? _t({ message: 'Try a different search.' })
            : _t({
                message: 'Upload a file or create a folder to get started.',
              })}
        </EmptyDescription>
      </EmptyHeader>
      {search ? (
        <EmptyContent>
          <Button size="sm" variant="outline" onClick={() => setSearch('')}>
            <UiTrans>Clear search</UiTrans>
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  )
  const gridResults = (
    <div className={mediaGridClassName}>
      {pageEntries.map((entry) => (
        <MediaGridEntry key={entry.path} {...entryProps(entry)} />
      ))}
    </div>
  )
  const centerEmptyGrid =
    view === 'grid' &&
    (manifestUnavailable ||
      (!folderPending && Boolean(data) && !visible.length))
  const mediaResults = (
    <div
      ref={resultsRef}
      role="region"
      aria-label={_t({ message: 'Media' })}
      tabIndex={-1}
      className={cn(
        variant === 'page' && 'scroll-mt-16',
        centerEmptyGrid && 'flex min-h-0 flex-1 flex-col',
      )}
      aria-busy={query.isFetching}
      inert={query.isPlaceholderData}
    >
      {query.error && data && view !== 'list' ? (
        <LoadError
          error={query.error}
          message={_t({ message: 'Could not refresh media.' })}
          stale
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : null}
      {manifestUnavailable ? (
        view === 'list' ? (
          tableResults
        ) : (
          <Empty role="alert" className="min-h-64">
            <EmptyHeader>
              <EmptyTitle>
                <UiTrans>Could not load media</UiTrans>
              </EmptyTitle>
              <EmptyDescription>
                {mediaDenial
                  ? userFacingError(query.error, '', mediaI18n)
                  : _t({ message: 'Please try again.' })}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              {mediaDenial?.actionUrl ? (
                <Button asChild size="sm" variant="outline">
                  <a href={mediaDenial.actionUrl} rel="noreferrer">
                    <UiTrans>Learn more</UiTrans>
                  </a>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  aria-busy={query.isFetching}
                  disabled={query.isFetching}
                  onClick={() => void query.refetch()}
                >
                  <UiTrans>Try again</UiTrans>
                  {query.isFetching ? (
                    <Spinner aria-hidden="true" data-icon="inline-end" />
                  ) : null}
                </Button>
              )}
            </EmptyContent>
          </Empty>
        )
      ) : folderPending || !data ? (
        <MediaBrowserSkeleton view={view} />
      ) : view === 'list' ? (
        tableResults
      ) : visible.length ? (
        gridResults
      ) : (
        emptyResults
      )}
      {!folderPending && !manifestUnavailable && pageCount > 1 ? (
        <nav
          aria-label={_t({ message: 'Media pagination' })}
          className="mt-4 flex items-center justify-between gap-2"
        >
          <span className="text-sm text-muted-foreground">
            <UiTrans>
              {first}–{last} of {total}
            </UiTrans>
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0}
              onClick={() => changePage(page - 1)}
            >
              <UiTrans>Previous</UiTrans>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page === pageCount - 1}
              onClick={() => changePage(page + 1)}
            >
              <UiTrans>Next</UiTrans>
            </Button>
          </div>
        </nav>
      ) : null}
    </div>
  )

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={mediaDropTarget}
      onDragEnd={dropFile}
    >
      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-1 flex-col',
          // Dark dialogs use the same surface color as muted skeletons.
          variant === 'embedded' &&
            folderPending &&
            'dark:[--muted:var(--border)]',
          className,
        )}
      >
        <RepositoryPageHeader
          className={cn(
            'shrink-0 md:gap-2 [&_[data-slot=repository-header-actions]]:gap-2',
            variant === 'embedded' &&
              'mb-2 min-h-0 border-0 bg-transparent p-0 md:min-h-0 md:p-0',
          )}
          refreshing={query.isFetching}
          configuredActions={repositoryActionControls}
          toolbar={
            <>
              {selectionControls}
              {searchControl}
            </>
          }
          actions={
            <>
              {viewControls}
              {manageControls}
            </>
          }
        >
          {showBreadcrumb &&
            (variant === 'page' || directoryPath !== rootPath) &&
            (data || manifestUnavailable ? (
              <MediaBreadcrumb
                compact={variant === 'embedded'}
                label={libraryLabel}
                path={directoryPath}
                rootPath={rootPath}
                onNavigate={navigate}
                allowDrop={canMove}
              />
            ) : (
              <Skeleton className="h-5 w-40" />
            ))}
          {!showBreadcrumb && directoryPath !== rootPath && (
            <Button
              aria-label={_t({ message: 'Parent folder' })}
              className="sm:hidden"
              size="icon"
              variant="outline"
              onClick={() => navigate(parentMediaPath(directoryPath, rootPath))}
            >
              <HugeiconsIcon aria-hidden="true" icon={ArrowUp} />
            </Button>
          )}
        </RepositoryPageHeader>
        <section
          className="relative flex min-h-0 flex-1 flex-col"
          onDragEnter={(event) => {
            if (uploadEnabled && event.dataTransfer.types.includes('Files')) {
              event.preventDefault()
              fileDragDepth.current++
              setDraggingFiles(true)
            }
          }}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('Files'))
              event.preventDefault()
          }}
          onDragLeave={() => {
            // Moving over children enters the new target before leaving the old one.
            if (fileDragDepth.current > 0 && --fileDragDepth.current === 0)
              setDraggingFiles(false)
          }}
          onDrop={(event) => {
            fileDragDepth.current = 0
            setDraggingFiles(false)
            if (!event.dataTransfer.types.includes('Files')) return
            event.preventDefault()
            if (uploadEnabled) void upload(event.dataTransfer.files)
          }}
        >
          {variant === 'embedded' && !centerEmptyGrid ? (
            <ScrollArea className="min-h-0 flex-1">{mediaResults}</ScrollArea>
          ) : variant === 'page' ? (
            <div className="flex min-h-0 flex-1 flex-col gap-8 p-4 md:p-6">
              <RepositoryContentTop />
              {mediaResults}
            </div>
          ) : (
            mediaResults
          )}
          {draggingFiles && uploadEnabled ? (
            <div className="pointer-events-none absolute inset-0 z-10">
              <div
                className={cn(
                  'flex h-full max-h-full p-2',
                  variant === 'page' &&
                    'sticky top-12 h-[calc(100dvh-3rem)] md:top-16 md:h-[calc(100dvh-4rem)]',
                )}
              >
                <div
                  data-media-upload-overlay
                  className="grid min-w-0 flex-1 place-items-center rounded-xl border-2 border-ring bg-ring/10 p-4"
                >
                  <div
                    role="status"
                    className="max-w-full rounded-full bg-ring px-3 py-1 wrap-anywhere text-center text-[13px] leading-[18px] font-medium text-neutral-950"
                  >
                    <UiTrans>Drop files into “{folder}”</UiTrans>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {conflict.dialog}
      <MediaDragOverlay />
      {moveEntry && (
        <MediaMoveDialog
          coordinates={coordinates}
          entry={moveEntry}
          rootPath={rootPath}
          label={
            data?.media.defaultLabel
              ? _t({ message: 'Media' })
              : (data?.media.label ?? coordinates.name)
          }
          count={moveFiles.length}
          onClose={closeAction}
          position={position}
          onCloseAutoFocus={restoreFileFocus}
          onMove={(destination) => void changeFiles(moveFiles, destination)}
        />
      )}

      <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <UiTrans>New folder</UiTrans>
            </DialogTitle>
            <DialogDescription>
              <UiTrans>Create a folder under {directoryPath}.</UiTrans>
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor={`${fieldPrefix}-folder`}>
              <UiTrans>Folder name</UiTrans>
            </FieldLabel>{' '}
            <Input
              id={`${fieldPrefix}-folder`}
              autoFocus
              placeholder={_t({ message: 'Folder name' })}
              value={folderName}
              onChange={(event) => setFolderName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && folderName.trim())
                  void createFolder()
              }}
            />
          </Field>
          <DialogFooter showCloseButton>
            <Button
              aria-busy={creatingFolder}
              disabled={creatingFolder || !folderName.trim()}
              onClick={() => void createFolder()}
            >
              <UiTrans>Create folder</UiTrans>
              {creatingFolder ? (
                <Spinner aria-hidden="true" data-icon="inline-end" />
              ) : null}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!renameEntry}
        onOpenChange={(open) => {
          if (!open) setRenameEntry(null)
        }}
      >
        <DialogContent onCloseAutoFocus={restoreFileFocus}>
          <DialogHeader>
            <DialogTitle>
              <UiTrans>Rename file</UiTrans>
            </DialogTitle>
            <DialogDescription>
              <UiTrans>
                Update any content that links to the old filename.
              </UiTrans>
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor={`${fieldPrefix}-filename`}>
              <UiTrans>Filename</UiTrans>
            </FieldLabel>{' '}
            <Input
              id={`${fieldPrefix}-filename`}
              autoFocus
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && renameValue.trim()) void rename()
              }}
            />
          </Field>
          <DialogFooter showCloseButton>
            <Button
              aria-busy={renaming}
              disabled={renaming || !renameValue.trim()}
              onClick={() => void rename()}
            >
              <UiTrans>Rename</UiTrans>
              {renaming ? (
                <Spinner aria-hidden="true" data-icon="inline-end" />
              ) : null}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!deleteEntry}
        onOpenChange={(open) => {
          if (!open) closeAction()
        }}
      >
        <AlertDialogContent onCloseAutoFocus={restoreFileFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteFiles.length > 1 ? (
                <UiTrans>Delete {deleteFiles.length} files?</UiTrans>
              ) : (
                <UiTrans>Delete {deleteEntry?.name}?</UiTrans>
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteFiles.length > 1 ? (
                <UiTrans>
                  Deleting these files can break links in your content.
                </UiTrans>
              ) : (
                <UiTrans>
                  Deleting this file can break links to it in your content.
                </UiTrans>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <UiTrans>Cancel</UiTrans>
            </AlertDialogCancel>
            <AlertDialogAction
              aria-busy={deleting}
              variant="destructive"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault()
                void changeFiles(deleteFiles)
              }}
            >
              <UiTrans>Delete</UiTrans>
              {deleting && deleteFiles.length > 1 && (
                <span aria-live="polite">
                  {position}/{deleteFiles.length}
                </span>
              )}
              {deleting ? (
                <Spinner aria-hidden="true" data-icon="inline-end" />
              ) : null}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DndContext>
  )
}
