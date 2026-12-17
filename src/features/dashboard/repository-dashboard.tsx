import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { Fragment, useEffect, useState } from 'react'

import type { RepositoryTemplate } from '#/shared/repository-templates'
import { useConnectGithub } from '#/features/account/use-connect-github'
import { ProjectLoadError } from './project-load-error'
import { Spinner } from '#/components/ui/spinner'
import { Button } from '#/components/ui/button'
import { RepositoryIllustration } from '#/components/empty-illustration'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#/components/ui/empty'
import { AppHeader, AppHeaderSkeleton } from '#/features/account/app-header'
import {
  DashboardBeforePicker,
  DashboardBeforeRecents,
  DashboardTop,
} from '#/features/plugins/ui-slot'

import {
  initialRepositoryAccount,
  RepositorySelector,
} from './repository-selector'
import { RepositoryTemplates } from './repository-templates'
import {
  RepositoryDashboardContentSkeleton,
  RepositoryDashboardFrame,
} from './repository-loading'
import { RecentRepositoryList } from './recent-repository-list'
import { readRecentRepositories } from './recent-repositories'

import type {
  RepositoryAccount,
  RepositorySummary,
} from '#/server/repository/repositories'
import type { CurrentUser } from '#/lib/authentication'

type RepositoryDashboardData = {
  projects?: RepositorySummary[]
  projectsUpdatedAt?: number
  accounts: readonly RepositoryAccount[]
  githubAppInstallAvailable: boolean
  githubConnected: boolean
  githubAvailable?: boolean
  template?: RepositoryTemplate
  isAdmin: boolean
  user: CurrentUser
}

export function RepositoryDashboard(
  props: (RepositoryDashboardData | { pendingUserId: string }) & {
    recovery?: { error: Error; retrying: boolean; onRetry: () => void }
  },
) {
  const { t: _t } = useUiMessages()
  const pending = 'pendingUserId' in props
  const userId = pending ? props.pendingUserId : props.user.id
  return (
    <RepositoryDashboardFrame
      header={
        pending ? (
          <AppHeaderSkeleton />
        ) : (
          <AppHeader isAdmin={props.isAdmin} user={props.user} />
        )
      }
      history={
        <Fragment key={userId}>
          <DashboardTop accountId={userId} />
          <DashboardBeforeRecents accountId={userId} />
          <RecentRepositoryList account={userId} />
          <DashboardBeforePicker accountId={userId} />
        </Fragment>
      }
      label={
        pending && !props.recovery
          ? _t({ message: 'Loading projects' })
          : undefined
      }
    >
      {props.recovery ? (
        <ProjectLoadError
          {...props.recovery}
          stale={!pending}
          message={_t({ message: 'Could not load projects.' })}
        />
      ) : null}
      {pending ? (
        props.recovery ? null : (
          <RepositoryDashboardContentSkeleton />
        )
      ) : (
        <RepositoryDashboardContent {...props} />
      )}
    </RepositoryDashboardFrame>
  )
}

function RepositoryDashboardContent({
  projects,
  projectsUpdatedAt,
  accounts,
  githubAppInstallAvailable,
  githubConnected,
  githubAvailable,
  template,
  user,
}: RepositoryDashboardData) {
  const { t: _t } = useUiMessages()

  const [selectedAccount, setSelectedAccount] =
    useState<RepositoryAccount | null>(null)

  useEffect(() => {
    let recentOwner: string | undefined
    try {
      recentOwner = readRecentRepositories(user.id)[0]?.owner
    } catch {
      // History is optional when browser storage is unavailable.
    }
    setSelectedAccount(
      (current) =>
        accounts.find(
          (account) =>
            current !== null &&
            account.login.toLowerCase() === current.login.toLowerCase() &&
            account.installationId === current.installationId,
        ) ??
        initialRepositoryAccount(accounts, user.githubUsername, recentOwner),
    )
  }, [accounts, user.githubUsername, user.id])
  const email = user.email
  const installations = accounts.filter((account) => !account.collaboratorOnly)
  const needsSetup = template && (!githubConnected || !installations.length)

  return (
    <>
      {needsSetup && !githubConnected ? (
        <TemplateConnection
          userId={user.id}
          template={template}
          available={githubAvailable}
        />
      ) : null}
      {accounts.length ? (
        <div className="space-y-8">
          <section className="space-y-4">
            <h1 className="text-lg font-medium tracking-tight">
              <UiTrans>Open a project</UiTrans>
            </h1>
            <RepositorySelector
              initialProjects={
                accounts.length === 1 && selectedAccount === accounts[0]
                  ? projects
                  : undefined
              }
              projectsUpdatedAt={projectsUpdatedAt}
              accounts={accounts}
              selectedAccount={selectedAccount}
              onAccountSelect={setSelectedAccount}
              canManageRepositories={Boolean(
                githubConnected && githubAppInstallAvailable,
              )}
              email={user.email}
              githubConnected={githubConnected}
            />
          </section>
          {githubConnected && installations.length ? (
            <RepositoryTemplates
              accounts={installations}
              defaultAccount={
                selectedAccount?.collaboratorOnly ? null : selectedAccount
              }
              selected={template}
            />
          ) : null}
        </div>
      ) : null}
      {githubConnected && (!accounts.length || needsSetup) ? (
        <Empty className="border-0">
          <EmptyHeader>
            {githubAppInstallAvailable ? <RepositoryIllustration /> : null}
            <EmptyTitle>
              {template
                ? template.name
                : githubAppInstallAvailable
                  ? _t({ message: 'Connect your repositories' })
                  : _t({ message: 'GitHub App unavailable' })}
            </EmptyTitle>
            <EmptyDescription>
              {githubAppInstallAvailable
                ? _t({
                    message:
                      'Choose which repositories Pages\u00a0CMS can access on GitHub.',
                  })
                : _t({
                    message:
                      'Ask your administrator to configure the GitHub App.',
                  })}
            </EmptyDescription>
          </EmptyHeader>
          {githubAppInstallAvailable ? (
            <EmptyContent>
              <Button asChild size="sm">
                <a
                  href={
                    template
                      ? `/api/github-app/install?template=${template.id}`
                      : '/api/github-app/install'
                  }
                >
                  <UiTrans>Install GitHub App</UiTrans>
                </a>
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : !accounts.length && !githubConnected && !template ? (
        <Empty className="border-0">
          <EmptyHeader>
            <RepositoryIllustration />
            <EmptyTitle>
              <UiTrans>No projects yet</UiTrans>
            </EmptyTitle>
            <EmptyDescription>
              <UiTrans>
                Ask a project owner to invite{' '}
                <span className="font-medium text-foreground break-all">
                  {email}
                </span>{' '}
                to a repository. Projects will appear here once you have access.
              </UiTrans>
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
    </>
  )
}

function TemplateConnection({
  userId,
  template,
  available,
}: {
  userId: string
  template: RepositoryTemplate
  available?: boolean
}) {
  const { connecting, connectGithub } = useConnectGithub(
    userId,
    `/?template=${template.id}`,
  )
  return (
    <Empty className="border-0">
      <EmptyHeader>
        {available ? <RepositoryIllustration /> : null}
        <EmptyTitle>{template.name}</EmptyTitle>
        <EmptyDescription>
          {available ? (
            <UiTrans>Connect to access your GitHub repositories.</UiTrans>
          ) : (
            <UiTrans>
              GitHub sign-in is disabled. Ask an administrator to enable it to
              create a site.
            </UiTrans>
          )}
        </EmptyDescription>
      </EmptyHeader>
      {available ? (
        <EmptyContent>
          <Button
            type="button"
            size="sm"
            aria-busy={connecting}
            disabled={connecting}
            onClick={() => void connectGithub()}
          >
            <UiTrans>Sign in with GitHub</UiTrans>
            {connecting ? <Spinner aria-hidden="true" /> : null}
          </Button>
        </EmptyContent>
      ) : null}
    </Empty>
  )
}
