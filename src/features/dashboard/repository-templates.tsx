import {
  Trans as UiTrans,
  useLingui as useUiMessages,
} from '@lingui/react/macro'
import { TemplateCarousel } from './template-carousel'
import { TemplateCard } from './repository-template-preview'
import { HugeiconsIcon } from '@hugeicons/react'
import { authenticationQueryOptions } from '#/client/queries/session'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'
import ArrowUpRight from '@hugeicons/core-free-icons/ArrowUpRight01Icon'
import ChevronsUpDown from '@hugeicons/core-free-icons/UnfoldMoreIcon'

import { Checkbox } from '#/components/ui/checkbox'
import {
  REPOSITORY_NAME_TAKEN,
  repositoryNameIssue,
} from '#/shared/repository-name'
import { Spinner } from '#/components/ui/spinner'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldError,
  FieldContent,
  FieldLabel,
} from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { notifyError, OperationAcknowledgementError } from '#/lib/notifications'
import { copyRepositoryTemplate } from '#/client/api/repositories'
import {
  REPOSITORY_TEMPLATES,
  selectTemplate,
} from '#/shared/repository-templates'

import type { RepositoryTemplate } from '#/shared/repository-templates'
import type { RepositoryAccount } from '#/server/repository/repositories'

type TemplateProps = {
  selected?: RepositoryTemplate
  accounts: readonly RepositoryAccount[]
  defaultAccount: RepositoryAccount | null
}

export function RepositoryTemplates({ selected, ...accounts }: TemplateProps) {
  const navigate = useNavigate({ from: '/' })

  function updateSelection(id?: string) {
    void navigate({
      replace: true,
      search: (previous) => selectTemplate(previous, id),
    })
  }

  return (
    <Dialog
      open={!!selected}
      onOpenChange={(open) =>
        updateSelection(open ? REPOSITORY_TEMPLATES[0].id : undefined)
      }
    >
      <TemplateCard />
      {selected && (
        <TemplateForm
          {...accounts}
          selected={selected}
          onSelect={updateSelection}
        />
      )}
    </Dialog>
  )
}

function TemplateForm({
  accounts,
  defaultAccount,
  selected,
  onSelect,
}: TemplateProps & {
  selected: RepositoryTemplate
  onSelect: (id: string) => void
}) {
  const { t: _t } = useUiMessages()

  const router = useRouter()
  const client = useQueryClient()
  const [installationId, setInstallationId] = useState<number>()
  const selectedAccount =
    accounts.find((account) => account.installationId === installationId) ??
    defaultAccount ??
    accounts[0]
  const [customName, setCustomName] = useState<string>()
  const name = customName ?? selected.id
  const [isPrivate, setIsPrivate] = useState(false)
  const canCreate = selectedAccount.canCreateRepositories !== false
  const copy = useMutation({
    onError: (error, variables) => {
      if (error.message === REPOSITORY_NAME_TAKEN) return
      notifyError(error, _t({ message: 'Could not create the repository.' }), {
        account: variables.accountId,
      })
    },
    mutationFn: (_variables: { accountId?: string }) =>
      copyRepositoryTemplate({
        account: selectedAccount,
        name,
        template: selected.repository,
        private: isPrivate,
      }),
    onSuccess: async (repository, variables) => {
      if (
        client.getQueryData(authenticationQueryOptions().queryKey)?.user?.id !==
        variables.accountId
      )
        return
      const { toast } = await import('#/lib/notifications')
      try {
        await router.navigate({
          replace: true,
          to: '/github/$owner/$repo/$branch',
          params: {
            owner: repository.owner,
            repo: repository.repo,
            branch: repository.defaultBranch,
          },
        })
      } catch (error) {
        throw new OperationAcknowledgementError(error)
      }
      toast.success(_t({ message: `Repository “${repository.repo}” created` }))
    },
  })

  const issue = repositoryNameIssue(name)
  const nameError =
    issue === 'length'
      ? _t({ message: 'Enter a name between 1 and 100 characters.' })
      : issue === 'characters'
        ? _t({
            message:
              'Use letters A–Z, numbers, hyphens, underscores and periods. Spaces aren’t allowed.',
          })
        : issue === 'dots'
          ? _t({
              message:
                'Avoid leading, trailing or consecutive periods and the .git suffix.',
            })
          : copy.error?.message === REPOSITORY_NAME_TAKEN
            ? _t({
                message: 'This name is already taken in the selected account.',
              })
            : undefined
  const disabled = copy.isPending || !canCreate || !!nameError
  return (
    <DialogContent
      className="sm:max-w-lg"
      showCloseButton={!copy.isPending}
      onEscapeKeyDown={(event) => {
        if (copy.isPending) event.preventDefault()
      }}
      onInteractOutside={(event) => {
        if (copy.isPending) event.preventDefault()
      }}
      onOpenAutoFocus={(event) => {
        event.preventDefault()
        if (event.currentTarget instanceof HTMLElement)
          event.currentTarget
            .querySelector<HTMLInputElement>('input:checked')
            ?.focus({ preventScroll: true })
      }}
    >
      <DialogHeader>
        <DialogTitle className="pr-8 leading-snug">
          <UiTrans>Create your site</UiTrans>
        </DialogTitle>
        <DialogDescription className="sr-only">
          <UiTrans>
            Pages CMS will copy the template to a new GitHub repository.
          </UiTrans>
        </DialogDescription>
      </DialogHeader>
      <form
        className="grid min-w-0 gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (disabled) return
          copy.mutate({
            accountId: client.getQueryData(
              authenticationQueryOptions().queryKey,
            )?.user?.id,
          })
        }}
      >
        <TemplateCarousel
          selected={selected}
          onSelect={(id) => {
            copy.reset()
            onSelect(id)
          }}
          disabled={copy.isPending}
        />
        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel id="template-account-label" htmlFor="template-account">
              <UiTrans>Account</UiTrans>
            </FieldLabel>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  id="template-account"
                  aria-labelledby="template-account-label template-login"
                  aria-describedby={
                    !canCreate ? 'template-permission' : undefined
                  }
                  disabled={copy.isPending}
                  className="w-full min-w-0 justify-start"
                  variant="outline"
                >
                  <img
                    alt=""
                    className="size-5 shrink-0 rounded"
                    data-icon="inline-start"
                    src={`https://github.com/${encodeURIComponent(selectedAccount.login)}.png?size=48`}
                  />
                  <span id="template-login" className="truncate">
                    {selectedAccount.login}
                  </span>
                  <HugeiconsIcon
                    aria-hidden="true"
                    icon={ChevronsUpDown}
                    className="ml-auto text-muted-foreground"
                    data-icon="inline-end"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-max min-w-[max(8rem,var(--radix-dropdown-menu-trigger-width))] max-w-[calc(100vw-2rem)]"
              >
                {accounts.map((account) => (
                  <DropdownMenuItem
                    key={`${account.login}:${account.installationId}`}
                    onSelect={() => {
                      copy.reset()
                      setInstallationId(account.installationId)
                    }}
                  >
                    <img
                      alt=""
                      className="size-5 shrink-0 rounded"
                      src={`https://github.com/${encodeURIComponent(account.login)}.png?size=48`}
                    />
                    {account.login}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {!canCreate && (
              <FieldDescription id="template-permission" role="status">
                <UiTrans>
                  The GitHub App can’t create repositories in this account.
                  Choose another account or ask an administrator to enable
                  repository creation.
                </UiTrans>
              </FieldDescription>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="template-name">
              <UiTrans>Name</UiTrans>
            </FieldLabel>
            <Input
              id="template-name"
              aria-invalid={!!nameError}
              aria-describedby={
                nameError
                  ? 'template-name-error template-name-help'
                  : 'template-name-help'
              }
              maxLength={100}
              required
              disabled={copy.isPending}
              value={name}
              onChange={(event) => {
                copy.reset()
                setCustomName(
                  event.target.value === selected.id
                    ? undefined
                    : event.target.value,
                )
              }}
            />
            <FieldError id="template-name-error">{nameError}</FieldError>
            <FieldDescription id="template-name-help">
              <UiTrans>
                We'll use this name for your new GitHub repository. It must be
                unique within the selected account.
              </UiTrans>
            </FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <Checkbox
              id="template-private"
              checked={isPrivate}
              disabled={copy.isPending}
              onCheckedChange={(value) => setIsPrivate(value === true)}
              aria-describedby="template-visibility"
            />
            <FieldContent>
              <FieldLabel htmlFor="template-private">
                <UiTrans>Private repository</UiTrans>
              </FieldLabel>
              <FieldDescription id="template-visibility" aria-live="polite">
                {isPrivate ? (
                  <UiTrans>Only people with access can view it.</UiTrans>
                ) : (
                  <UiTrans>
                    Leave unchecked to create a public repository.
                  </UiTrans>
                )}
              </FieldDescription>
            </FieldContent>
          </Field>
        </FieldGroup>
        <DialogFooter className="sm:items-center sm:justify-between">
          <Button
            asChild
            variant="outline"
            className="h-auto min-h-8 min-w-0 shrink py-1 text-center whitespace-normal"
          >
            <a
              href={`https://github.com/${selected.repository}`}
              target="_blank"
              rel="noreferrer"
            >
              <UiTrans>See {selected.name} template on GitHub</UiTrans>
              <HugeiconsIcon
                icon={ArrowUpRight}
                className="opacity-50"
                aria-hidden="true"
                data-icon="inline-end"
              />
            </a>
          </Button>
          <Button aria-busy={copy.isPending} disabled={disabled} type="submit">
            <UiTrans>Create site</UiTrans>
            {copy.isPending ? <Spinner aria-hidden="true" /> : null}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
