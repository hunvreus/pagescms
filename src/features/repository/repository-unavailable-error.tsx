import { useRouteRetry } from '#/hooks/use-route-retry'
import { Spinner } from '#/components/ui/spinner'
import { Link } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { Trans as UiTrans } from '@lingui/react/macro'

import { ApiNotFoundError } from '#/client/api'
import { Button } from '#/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#/components/ui/empty'
import { RootError } from '#/components/root-error'

export function RepositoryUnavailableError(props: ErrorComponentProps) {
  const { retry, retrying } = useRouteRetry(props.reset)
  if (
    !(props.error instanceof Error) ||
    !(
      props.error instanceof ApiNotFoundError ||
      props.error.name === 'AccessDeniedError' ||
      props.error.message.startsWith('You do not have permission to access ')
    )
  )
    return <RootError {...props} />

  return (
    <main className="flex min-h-screen items-center justify-center p-4 md:p-6">
      <Empty className="max-w-sm">
        <EmptyHeader>
          <EmptyTitle>
            <UiTrans>Repository not found</UiTrans>
          </EmptyTitle>
          <EmptyDescription>
            <UiTrans>
              This repository may not exist, or you may not have access to it.
            </UiTrans>
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            size="sm"
            onClick={() => void retry()}
            disabled={retrying}
            aria-busy={retrying}
          >
            <UiTrans>Try again</UiTrans>
            {retrying && <Spinner />}
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/">
              <UiTrans>Back to projects</UiTrans>
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  )
}
