import { getSocialCallbackUrl } from '#/lib/auth-redirect'
import {
  useLingui as useUiMessages,
  Trans as UiTrans,
} from '@lingui/react/macro'
import { Spinner } from '#/components/ui/spinner'
import { lazy, Suspense, useEffect, useId, useState } from 'react'
import deployment from '#pagescms/deployment/client'

import { GitHubIcon } from '#/components/github-icon'
import { notifyError, toast } from '#/lib/notifications'
import { OtpVerificationForm } from '#/components/otp-verification-form'
import { Button } from '#/components/ui/button'
import { Field, FieldError } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { emailOtp, signIn } from '#/client/api/auth'
import { readAuthenticationState } from '#/client/api/authentication'

import type { AuthenticationState } from '#/lib/authentication'

const SignInLegal = deployment.ui.signInLegal
  ? lazy(deployment.ui.signInLegal)
  : null

type SignInStep = 'email' | 'otp'
type SocialProvider = 'github' | 'google'
type PendingMethod = SocialProvider | 'email' | 'otp' | null

// Sending and verifying have separate limits. Only count down when the
// server supplies a delay. The per-address send limit has no retry header.
function retrySeconds(headers: Headers) {
  for (const key of ['Retry-After', 'X-Retry-After']) {
    const value = headers.get(key)?.trim()
    if (!value) continue
    const seconds = /^\d+$/.test(value)
      ? Number(value)
      : Math.ceil((Date.parse(value) - Date.now()) / 1000)
    if (Number.isSafeInteger(seconds) && seconds > 0)
      return Math.min(seconds, 86_400)
  }
  return 0
}

function useRetryAfter() {
  const [seconds, setSeconds] = useState(0)
  const [deadline, setDeadline] = useState(0)
  useEffect(() => {
    if (!deadline) return
    function updateCountdown() {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setSeconds(remaining)
      if (!remaining) setDeadline(0)
    }
    const timer = window.setInterval(updateCountdown, 1000)
    document.addEventListener('visibilitychange', updateCountdown)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', updateCountdown)
    }
  }, [deadline])
  function onError({ response }: { response: Response }) {
    if (response.status !== 429) return
    const delay = retrySeconds(response.headers)
    if (delay) {
      setSeconds(delay)
      setDeadline(Date.now() + delay * 1000)
    }
  }
  return { seconds, onError }
}

function errorCode(error: unknown) {
  if (typeof error !== 'object' || error === null || !('code' in error)) return
  return typeof error.code === 'string' ? error.code : undefined
}

function authenticationError(error: unknown, fallback: string) {
  const code = errorCode(error)
  if (code === 'INVALID_OTP') return new Error('That code is incorrect.')
  if (code === 'OTP_EXPIRED') {
    return new Error('That code has expired. Request a new one.')
  }
  return new Error(fallback)
}

async function hasMatchingSession(email: string) {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 5_000)
  try {
    const { user } = await readAuthenticationState(controller.signal)
    return user?.email.toLowerCase() === email
  } catch {
    return false
  } finally {
    window.clearTimeout(timeout)
  }
}

export function SignInForm({
  callbackUrl,
  initialEmail,
  methods,
}: {
  callbackUrl: string
  initialEmail: string
  methods: AuthenticationState['methods']
}) {
  const { t: _t } = useUiMessages()

  const { t } = useUiMessages()
  const emailErrorId = useId()
  const codeNotificationId = useId()
  const [email, setEmail] = useState(initialEmail)
  const [otp, setOtp] = useState('')
  const [step, setStep] = useState<SignInStep>('email')
  const [pending, setPending] = useState<PendingMethod>(null)
  const [validationError, setValidationError] = useState<string>()
  const busy = pending !== null
  const sendLimit = useRetryAfter()
  const verifyLimit = useRetryAfter()
  const limitMessage = t`Too many attempts. Please wait before trying again.`

  async function signInWithProvider(provider: SocialProvider) {
    setPending(provider)
    try {
      const result = await signIn.social({
        provider,
        callbackURL: getSocialCallbackUrl(callbackUrl),
        errorCallbackURL: '/auth/error',
        disableRedirect: true,
      })
      if (result.error) throw result.error
      if (!result.data.url) throw new Error('OAuth authorization URL missing')
      window.location.assign(result.data.url)
    } catch (cause) {
      notifyError(
        authenticationError(
          cause,
          `${provider === 'github' ? 'GitHub' : 'Google'} sign-in is temporarily unavailable. Try again.`,
        ),
        _t({ message: 'Could not sign in. Try again.' }),
      )
      setPending(null)
    }
  }

  async function sendCode() {
    if (busy || sendLimit.seconds) return
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      setValidationError('Enter a valid email address.')
      return
    }

    setValidationError(undefined)
    setPending('email')
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 15_000)
    try {
      const result = await emailOtp.sendVerificationOtp({
        email: normalizedEmail,
        type: 'sign-in',
        fetchOptions: { onError: sendLimit.onError, signal: controller.signal },
      })
      if (result.error?.status === 429) {
        notifyError(null, limitMessage, { id: codeNotificationId })
        return
      }
      if (result.error) throw result.error
      toast.dismiss(codeNotificationId)
      setEmail(normalizedEmail)
      setOtp('')
      setStep('otp')
    } catch (cause) {
      notifyError(
        authenticationError(
          cause,
          'Email sign-in is temporarily unavailable. Try again.',
        ),
        _t({ message: 'Could not sign in. Try again.' }),
      )
    } finally {
      window.clearTimeout(timeout)
      setPending(null)
    }
  }

  async function verifyCode() {
    if (busy || verifyLimit.seconds) return
    if (!/^\d{6}$/.test(otp)) {
      setValidationError('Enter the 6-digit code.')
      return
    }

    setValidationError(undefined)
    setPending('otp')
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 15_000)
    let redirecting = false
    try {
      const result = await signIn.emailOtp({
        email,
        otp,
        fetchOptions: {
          onError: verifyLimit.onError,
          signal: controller.signal,
        },
      })
      if (result.error?.status === 429) {
        notifyError(null, limitMessage, { id: codeNotificationId })
        return
      }
      if (result.error) throw result.error
      window.location.assign(callbackUrl)
      redirecting = true
    } catch (cause) {
      const code = errorCode(cause)
      const interrupted =
        controller.signal.aborted ||
        cause instanceof TypeError ||
        (cause instanceof Error && cause.name === 'AbortError') ||
        (typeof cause === 'object' &&
          cause !== null &&
          'status' in cause &&
          typeof cause.status === 'number' &&
          cause.status >= 500)
      // A successful verification can consume the code before the browser receives its response.
      if (
        (interrupted || code === 'INVALID_OTP') &&
        (await hasMatchingSession(email))
      ) {
        window.location.assign(callbackUrl)
        redirecting = true
        return
      }
      if (interrupted) {
        setOtp('')
        notifyError(
          null,
          t`Sign-in was interrupted. Select “Resend code” to get another email.`,
          { id: codeNotificationId },
        )
      } else if (code === 'INVALID_OTP' || code === 'OTP_EXPIRED')
        setValidationError(
          authenticationError(cause, 'Could not verify the code.').message,
        )
      else
        notifyError(
          authenticationError(
            cause,
            'Could not verify the sign-in code. Try again.',
          ),
          _t({ message: 'Could not verify the sign-in code. Try again.' }),
        )
    } finally {
      window.clearTimeout(timeout)
      if (!redirecting) setPending(null)
    }
  }

  const legalCopy = SignInLegal ? (
    <Suspense fallback={null}>
      <SignInLegal />
    </Suspense>
  ) : null

  if (step === 'otp') {
    return (
      <div className="space-y-6">
        <OtpVerificationForm
          busy={busy}
          email={email}
          otp={otp}
          pending={pending === 'otp'}
          resendPending={pending === 'email'}
          resendDelay={sendLimit.seconds}
          verifyDelay={verifyLimit.seconds}
          onChange={(value) => {
            setOtp(value)
            setValidationError(undefined)
          }}
          onResend={() => void sendCode()}
          onSignInAnotherWay={() => {
            toast.dismiss(codeNotificationId)
            setStep('email')
            setOtp('')
            setValidationError(undefined)
          }}
          onSubmit={(event) => {
            event.preventDefault()
            void verifyCode()
          }}
          validationError={validationError}
        />
        {legalCopy}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2 text-center">
        <h1 className="text-lg font-medium tracking-tight">
          <UiTrans>Sign in to Pages CMS</UiTrans>
        </h1>
      </header>

      {methods.github || methods.google ? (
        <div className="space-y-2">
          {methods.github ? (
            <Button
              aria-busy={pending === 'github'}
              className="w-full"
              disabled={busy}
              onClick={() => void signInWithProvider('github')}
              type="button"
            >
              <GitHubIcon data-icon="inline-start" />
              <UiTrans>Sign in with GitHub</UiTrans>
              {pending === 'github' ? (
                <Spinner data-icon="inline-end" aria-hidden="true" />
              ) : null}
            </Button>
          ) : null}
          {methods.google ? (
            <Button
              aria-busy={pending === 'google'}
              className="w-full"
              disabled={busy}
              onClick={() => void signInWithProvider('google')}
              type="button"
              variant="outline"
            >
              <UiTrans>Sign in with Google</UiTrans>
              {pending === 'google' ? (
                <Spinner data-icon="inline-end" aria-hidden="true" />
              ) : null}
            </Button>
          ) : null}
        </div>
      ) : null}

      {(methods.github || methods.google) && methods.email ? (
        <div className="relative text-center text-xs uppercase text-muted-foreground before:absolute before:inset-x-0 before:top-1/2 before:border-t before:border-border">
          <span className="relative bg-background px-2">
            <UiTrans>Or</UiTrans>
          </span>
        </div>
      ) : null}

      {methods.email ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault()
            void sendCode()
          }}
        >
          <Field data-invalid={Boolean(validationError)}>
            <Input
              aria-invalid={Boolean(validationError)}
              aria-label={t`Email`}
              aria-describedby={validationError ? emailErrorId : undefined}
              autoComplete="email"
              disabled={busy}
              name="email"
              placeholder={t`Email`}
              required
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setValidationError(undefined)
              }}
            />
            <FieldError id={emailErrorId}>{validationError}</FieldError>
          </Field>
          <Button
            aria-busy={pending === 'email'}
            className="w-full"
            disabled={busy || sendLimit.seconds > 0}
            type="submit"
          >
            <UiTrans>Continue with email</UiTrans>
            {sendLimit.seconds > 0 ? ` (${sendLimit.seconds}s)` : null}
            {pending === 'email' ? (
              <Spinner data-icon="inline-end" aria-hidden="true" />
            ) : null}
          </Button>
        </form>
      ) : null}

      {!methods.github && !methods.google && !methods.email ? (
        <p className="rounded-lg border bg-muted/50 p-4 text-sm leading-6 text-muted-foreground">
          <UiTrans>
            No sign-in provider is configured. Add GitHub or Google credentials,
            or an email plugin to this deployment.
          </UiTrans>
        </p>
      ) : null}

      {legalCopy}
    </div>
  )
}
