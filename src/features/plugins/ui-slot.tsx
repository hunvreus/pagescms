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
      <Contribution key={index} {...props} />
    ))
  }
}

export const ProfileSetupFields = createSlot('profileSetupFields')
export const DashboardTop = createSlot('dashboardTop')
export const DashboardBeforeRecents = createSlot('dashboardBeforeRecents')
export const DashboardBeforePicker = createSlot('dashboardBeforePicker')
export const RepositoryPageTop = createSlot('repositoryPageTop')
export const RepositorySidebarFooter = createSlot('repositorySidebarFooter')
