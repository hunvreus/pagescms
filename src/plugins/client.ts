import type { ErrorTranslation } from '#/i18n/errors'
import type { Messages } from '@lingui/core'
import type { UiMessage } from '#/i18n/message'

import type { z } from 'zod'
import type { QueryClient } from '@tanstack/react-query'
import type { ComponentType, ReactNode } from 'react'
import type { FieldDefinition, FieldViewProps } from '#/fields/definition'
import type { FieldRendererProps } from '#/features/editor/fields/field-renderer-registry'

export type { ErrorTranslation } from '#/i18n/errors'

export type { UiMessage } from '#/i18n/message'

export type { FieldDefinition, FieldViewProps, FieldRendererProps }

export type LazyClientContribution<TProps> = () => Promise<{
  default: ComponentType<TProps>
}>
export interface FieldPlugin {
  definition: FieldDefinition
  editor?: LazyClientContribution<FieldRendererProps>
  view?: LazyClientContribution<FieldViewProps>
  override?: boolean
}

export interface RepositoryPageProps {
  accountId: string
  canManage?: boolean
  owner: string
  repo: string
  branch: string
  repoId?: string
  HeaderActions?: ComponentType<{
    children: ReactNode
    placement?: 'actions' | 'toolbar'
  }>
}

export type RepositoryClientContribution = () => Promise<{
  default: ComponentType<RepositoryPageProps>
  /** Browser navigation preload; every server request must still authorize access. */
  preload?: (
    props: Omit<RepositoryPageProps, 'HeaderActions'>,
    queryClient: QueryClient,
  ) => Promise<void>
}>

export interface RepositoryPageContribution {
  /** Width of the shared column containing the page-top slot and page content. Defaults to wide. */
  contentWidth?: 'narrow' | 'wide'
  /** Repository pages are manager-only by default. Pages for admitted members provide their own entry point. */
  access?: 'manager' | 'repository'
  /** Additional member admission to this Admin page. The server must independently enforce it. */
  memberAccess?: (
    props: RepositoryPageProps,
    client: QueryClient,
  ) => {
    queryKey: readonly unknown[]
    queryFn: () => Promise<boolean>
    staleTime?: number
  }
  /** Project-relative route slug. Defaults to the contribution name; must be unique across plugins and core. */
  path?: string
  /** Admin position: core configuration=10, collaborators=20, actions=30, cache=40. Default=100. */
  order?: number
  label: UiMessage
  /** Optional decorative navigation icon; omitted icons use the default settings glyph. */
  icon?: ComponentType
  /** Optional browser wrapper for navigation interactions; entries render while it loads. */
  navigation?: LazyClientContribution<
    RepositoryPageProps & { children: ReactNode }
  >
  /** Non-interactive status displayed inside this page’s navigation link. */
  badge?: LazyClientContribution<RepositoryPageProps>
  /** Lightweight loading UI shared by route and data-loading states. */
  loading?: ComponentType<Partial<RepositoryPageProps>>
  load: LazyClientContribution<RepositoryPageProps>
}

export type ConfigurationPropertyChange =
  | { action: 'add' | 'replace'; schema: (zod: typeof z) => z.ZodType }
  | { action: 'remove' }

export interface ConfigurationSchemaContribution {
  media?: Readonly<Record<string, ConfigurationPropertyChange>>
}

export interface ConfigurationSetupOptions {
  action: ReactNode
  description?: ReactNode
  note?: ReactNode
}

export interface ConfigurationMenuAction {
  label: ReactNode
  disabled: boolean
  onSelect: (trigger: HTMLButtonElement | null) => void
}

export interface ConfigurationEditorContributionProps {
  accountId: string
  owner: string
  repo: string
  branch: string
  repoId?: string
  source: string
  disabled: boolean
  onChange: (source: string) => void
  /** Lock editing and Save while a contribution is preparing a replacement. */
  onBusyChange?: (busy: boolean) => void
  /** Default setup panel for an empty, unsaved configuration; retain it when this contribution is unavailable. */
  setup?: ReactNode
  /** Add an action to the first-run panel alongside import and documentation. */
  renderSetup?: (options: ConfigurationSetupOptions) => ReactNode
  /** Register an editor menu item outside setup. Clear with null on cleanup. */
  onMenuActionChange?: (action: ConfigurationMenuAction | null) => void
  /** Render shared contribution actions in the configuration page header. */
  renderActions?: (content: ReactNode) => ReactNode
}

export interface PluginPageProps {
  /** The original URL query string, without the leading `?`; repeated parameters and exact values are preserved. */
  search: string
}

/**
 * A standalone page served at its explicit absolute path. Pages render for
 * anonymous visitors too; server endpoints must authorize every request.
 */
export interface PluginPageContribution {
  /** Exact absolute path; its top-level segment is reserved for contributed pages. */
  path: string
  title: UiMessage
  loading?: ComponentType
  load: LazyClientContribution<PluginPageProps>
}

export interface AccountSectionContribution {
  /** Pending section body; the host renders its registered label. */
  loading?: ComponentType
  icon?: ComponentType
  id: string
  label: UiMessage
  order?: number
  load: LazyClientContribution<{ accountId: string }>
}

export type TranslationCatalogLoader = () => Promise<{ messages: Messages }>
/** Public, static compiled catalogs; English is the required fallback. */
export type PluginTranslations = { en: TranslationCatalogLoader } & Partial<
  Record<string, TranslationCatalogLoader>
>

export interface ClientSlotProps {
  entryActions: RepositoryPageProps & {
    name: string
    file: string
    collection: boolean
    raw?: boolean
    locale?: string
    revision?: string
    base?: string
    path?: string
    template?: string
    environment?: string
    menu: boolean
    /** True only when the configuration explicitly opts into menu links. */
    menuExplicit?: boolean
    renderPageActions: (options?: {
      fragment?: string
      preview?: { label: string; open: boolean; toggle: () => void }
      status?: {
        label: string
        state: 'success' | 'pending' | 'failure' | 'unknown'
        refresh?: { label: string; run: () => void }
        logs?: { label: string; href: string }
      }
    }) => ReactNode
    panel: HTMLElement | null
    bindings: Array<{
      target: string
      bind: 'text' | 'src' | 'html' | 'href'
      value: string
      markdown: boolean
    }>
  }
  appRoot: { accountId: string | null }
  profileSetupFields: {
    accountId: string
    disabled: boolean
    /** Register an optional write for a successful Continue. Returns its cleanup. */
    afterProfileSave: (save: () => Promise<void>) => () => void
  }
  dashboardTop: { accountId: string }
  dashboardBeforeRecents: { accountId: string }
  dashboardBeforePicker: { accountId: string }
  repositoryPageTop: RepositoryPageProps & { page: string; canManage: boolean }
  repositorySidebarFooter: RepositoryPageProps & { canManage: boolean }
}

export type ClientSlots = {
  [Name in keyof ClientSlotProps]?: LazyClientContribution<
    ClientSlotProps[Name]
  >
}

export interface ClientPlugin {
  id: string
  translations?: PluginTranslations
  errors?: () => Promise<readonly ErrorTranslation[]>
  pages?: Readonly<Record<string, PluginPageContribution>>
  configurationSchema?: ConfigurationSchemaContribution
  fields?: Readonly<Record<string, FieldPlugin>>
  repositoryPages?: Readonly<Record<string, RepositoryPageContribution>>
  ui?: {
    slots?: ClientSlots
    signInLegal?: LazyClientContribution<Record<string, never>>
    repositorySidebar?: LazyClientContribution<RepositoryPageProps>
    configurationEditor?: LazyClientContribution<ConfigurationEditorContributionProps>
    /** Sections on the account settings page. */
    accountSettings?: readonly AccountSectionContribution[]
    repositoryCollaborators?: RepositoryClientContribution
  }
}
