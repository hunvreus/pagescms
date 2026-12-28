import { CatchBoundary } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { authenticationQueryOptions } from '#/client/queries/session'
import { Suspense } from 'react'
import deployment from '#pagescms/deployment/client'
import { deferredComponent } from '#/lib/deferred-component'
import type { ClientSlotProps } from '#/plugins/client'

function createSlot<TName extends keyof ClientSlotProps>(name: TName) {
  type Props = ClientSlotProps[TName]
  const contributions = deployment.slots.flatMap((slots) => {
    const load = slots[name]
    return load ? [deferredComponent(load)] : []
  })

  return function Slot(props: Props) {
    return contributions.map((Contribution, index) => (
      <CatchBoundary
        key={index}
        getResetKey={() => props.accountId ?? null}
        errorComponent={() => null}
        onCatch={(error) =>
          console.warn(`Failed to render plugin slot ${name}`, error)
        }
      >
        <Suspense fallback={null}>
          <Contribution {...props} />
        </Suspense>
      </CatchBoundary>
    ))
  }
}

const RootSlot = createSlot('appRoot')
const hasRootSlot = deployment.slots.some((slots) => slots.appRoot)

function SessionSlot() {
  const { data } = useQuery({ ...authenticationQueryOptions(), enabled: false })
  return data ? <RootSlot accountId={data.user?.id ?? null} /> : null
}

export function AppRoot() {
  return hasRootSlot ? <SessionSlot /> : null
}

export const ProfileSetupFields = createSlot('profileSetupFields')
export const DashboardTop = createSlot('dashboardTop')
export const DashboardBeforeRecents = createSlot('dashboardBeforeRecents')
export const DashboardBeforePicker = createSlot('dashboardBeforePicker')
// One provider wraps the built-in page link. Keep it usable while loading or on failure.
const entryLoader = deployment.slots.find(
  (slots) => slots.entryActions,
)?.entryActions
const EntryProvider = entryLoader ? deferredComponent(entryLoader) : null

export function EntryActions(props: ClientSlotProps['entryActions']) {
  const fallback = props.renderPageActions()
  if (!EntryProvider) return fallback
  return (
    <CatchBoundary
      getResetKey={() => props.accountId}
      errorComponent={() => fallback}
      onCatch={(error) => console.warn('Failed to render entry actions', error)}
    >
      <Suspense fallback={fallback}>
        <EntryProvider {...props} />
      </Suspense>
    </CatchBoundary>
  )
}
export const RepositoryPageTop = createSlot('repositoryPageTop')
export const RepositorySidebarFooter = createSlot('repositorySidebarFooter')
