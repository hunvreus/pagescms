import { useRouteRetry } from '#/hooks/use-route-retry'
import { Spinner } from '#/components/ui/spinner'
import { useLingui } from '@lingui/react'

import { Link } from '@tanstack/react-router'

import { GitHubReconnectActions } from '#/features/account/github-reconnect-actions'
import { localizeErrorMessage } from '#/i18n/errors'
import { GitHubCredentialError } from '#/shared/github-auth-error'
import { Button } from '#/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '#/components/ui/empty'

import type { ErrorComponentProps } from '@tanstack/react-router'

export function RootError({ error, reset }: ErrorComponentProps) {
  const { i18n: fallbackI18n } = useLingui()
  const { retry, retrying } = useRouteRetry(reset)
  const reconnect = error instanceof GitHubCredentialError

  return (
    <main className="flex min-h-screen items-center justify-center p-4 md:p-6">
      <Empty className="max-w-sm">
        <EmptyHeader>
          <EmptyTitle>
            {fallbackI18n._(
              /* i18n */ {
                id: 'core.fallback.8d886c0ba6',
                message: 'Something went wrong',
              },
            )}
          </EmptyTitle>
          <EmptyDescription>
            {reconnect
              ? localizeErrorMessage(fallbackI18n, error.message)
              : fallbackI18n._(
                  /* i18n */ {
                    id: 'core.fallback.f05238b4c5',
                    message:
                      "We couldn't load this page. Try again or return to your projects.",
                  },
                )}
          </EmptyDescription>
          {!reconnect &&
          error instanceof Error &&
          'requestId' in error &&
          typeof error.requestId === 'string' &&
          'status' in error &&
          typeof error.status === 'number' &&
          error.status >= 500 ? (
            <code className="break-all text-xs text-muted-foreground" dir="ltr">
              {error.requestId}
            </code>
          ) : null}
        </EmptyHeader>
        <EmptyContent>
          {reconnect ? (
            <GitHubReconnectActions retry={retry} retrying={retrying} />
          ) : (
            <div className="flex items-center gap-2">
              <Button
                onClick={() => void retry()}
                disabled={retrying}
                aria-busy={retrying}
                size="sm"
                type="button"
                variant="outline"
              >
                {fallbackI18n._(
                  /* i18n */ {
                    id: 'core.fallback.042c862e44',
                    message: 'Try again',
                  },
                )}
                {retrying ? <Spinner /> : null}
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/">
                  {fallbackI18n._(
                    /* i18n */ {
                      id: 'core.fallback.0559813da2',
                      message: 'Back to projects',
                    },
                  )}
                </Link>
              </Button>
            </div>
          )}
        </EmptyContent>
      </Empty>
    </main>
  )
}
