import * as databaseSql from '#/server/db/sql'
import { describe, expect, it, vi } from 'vitest'

import { createRequestServices } from '#/server/context'
import { createDatabase } from '#/server/db/client'

describe('createRequestServices', () => {
  it('does not synchronize a GitHub profile on email-only session reads', async () => {
    const database = createDatabase({ url: 'file::memory:' })
    const services = createRequestServices(
      {
        BETTER_AUTH_SECRET: 'a-secure-auth-secret-with-32-characters',
        BETTER_AUTH_URL: 'https://app.pagescms.org',
        DATABASE_URL: 'file::memory:',
      },
      new Headers({ cookie: 'better-auth.session_token=test' }),
      { database, cacheDatabase: database },
    )
    const load = vi
      .spyOn(services.auth.api, 'getSession')
      .mockImplementation(
        async () =>
          ({ user: { id: 'email-user', githubUsername: null } }) as never,
      )
    const account = vi.spyOn(databaseSql, 'first')
    const user = vi.spyOn(database.query.userTable, 'findFirst')
    await services.getSession()
    await services.getSession()
    expect(load).toHaveBeenCalledOnce()
    expect(account).not.toHaveBeenCalled()
    expect(user).not.toHaveBeenCalled()
    load.mockRestore()
    account.mockRestore()
    user.mockRestore()
  })
  it('builds isolated request services from explicit bindings', () => {
    const database = createDatabase({ url: 'file::memory:' })
    const services = createRequestServices(
      {
        BETTER_AUTH_SECRET: 'a-secure-auth-secret-with-32-characters',
        BETTER_AUTH_URL: 'https://app.pagescms.org',
        DATABASE_URL: 'file::memory:',
      },
      new Headers(),
      { database, cacheDatabase: database },
    )

    expect(services.auth.handler).toBeTypeOf('function')
    expect(services.database.query.sessionTable).toBeDefined()
    expect(services.configuration.requireAccessPolicy).toBe(false)
  })

  it('uses deployment-level services supplied by the bootstrap', async () => {
    const database = createDatabase({ url: 'file::memory:' })
    const accessPolicy = {
      authorize: vi.fn(async () => ({ allowed: true as const })),
    }
    const services = createRequestServices(
      {
        BETTER_AUTH_SECRET: 'a-secure-auth-secret-with-32-characters',
        BETTER_AUTH_URL: 'https://app.pagescms.org',
        DATABASE_URL: 'file::memory:',
      },
      new Headers(),
      {
        database,
        cacheDatabase: database,
        deploymentServices: {
          accessPolicy,
          emailProvider: undefined,
          mediaProviderResolver: undefined,
          pluginRoutes: {},
          pluginHandlers: [],
          authExtension: { plugins: [], schema: {} },
          beforeAccountDelete: async () => {},
        },
      },
    )

    await services.access.authorize({
      operation: 'repository.read',
      principal: { type: 'anonymous' },
      tenant: { type: 'deployment', id: 'self-hosted' },
    })

    expect(accessPolicy.authorize).toHaveBeenCalledOnce()
    expect(services.emailProvider).toBeUndefined()
    expect(services.pluginRoutes).toBeDefined()
    expect(services.beforeAccountDelete).toBeDefined()
  })

  function workerAuth(init: () => Promise<void>, worker = true) {
    const database = createDatabase({ url: 'file::memory:' })
    const deploymentServices = {
      accessPolicy: undefined,
      emailProvider: undefined,
      mediaProviderResolver: undefined,
      pluginRoutes: {},
      pluginHandlers: [],
      beforeAccountDelete: undefined,
      authExtension: { plugins: [{ id: 'test-init', init }], schema: {} },
    }
    const keepAuthAlive = vi.fn<(promise: Promise<unknown>) => void>()
    const request = () =>
      createRequestServices(
        {
          BETTER_AUTH_SECRET: 'a-secure-auth-secret-with-32-characters',
          BETTER_AUTH_URL: 'https://app.example',
          DATABASE_URL: 'file::memory:',
        },
        new Headers(),
        {
          database,
          deploymentServices,
          keepAuthAlive: worker ? keepAuthAlive : undefined,
        },
      )
    return { request, keepAuthAlive }
  }

  it('protects one Worker initialization across concurrent and warm requests', async () => {
    let finish!: () => void
    const pending = new Promise<void>((resolve) => {
      finish = resolve
    })
    const init = vi.fn(() => pending)
    const { request, keepAuthAlive } = workerAuth(init)
    const first = request()
    expect(keepAuthAlive).not.toHaveBeenCalled()
    const auth = first.auth
    expect(request().auth).toBe(auth)
    expect(keepAuthAlive).toHaveBeenCalledOnce()
    finish()
    await keepAuthAlive.mock.calls[0][0]
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 120_000)
    try {
      expect(request().auth).toBe(auth)
      expect(keepAuthAlive).toHaveBeenCalledOnce()
      expect(init).toHaveBeenCalledOnce()
    } finally {
      clock.mockRestore()
    }
  })

  it('preserves the initialization error and retries on the next request', async () => {
    const error = new Error('test plugin init failed')
    const init = vi.fn(async () => {}).mockRejectedValueOnce(error)
    const { request, keepAuthAlive } = workerAuth(init)
    const failed = request().auth
    await Promise.all([
      expect(failed.$context).rejects.toBe(error),
      expect(keepAuthAlive.mock.calls[0][0]).rejects.toBe(error),
    ])
    const next = request().auth
    expect(next).not.toBe(failed)
    await next.$context
    expect(init).toHaveBeenCalledTimes(2)
  })

  it('evicts rejected Node auth without a Worker lifetime hook', async () => {
    const init = vi
      .fn(async () => {})
      .mockRejectedValueOnce(new Error('init failed'))
    const { request } = workerAuth(init, false)
    const failed = request().auth
    await expect(failed.$context).rejects.toThrow('init failed')
    const next = request().auth
    expect(next).not.toBe(failed)
    await next.$context
    expect(init).toHaveBeenCalledTimes(2)
  })

  it('recovers an abandoned initialization without evicting its replacement', async () => {
    let reject!: (error: Error) => void
    const pending = new Promise<void>((_, fail) => {
      reject = fail
    })
    const init = vi.fn(async () => {}).mockImplementationOnce(() => pending)
    const { request, keepAuthAlive } = workerAuth(init)
    const old = request().auth
    await vi.waitFor(() => expect(init).toHaveBeenCalledOnce())
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 120_000)
    try {
      const replacement = request().auth
      expect(replacement).not.toBe(old)
      await keepAuthAlive.mock.calls[1][0]
      const error = new Error('late failure')
      reject(error)
      await expect(keepAuthAlive.mock.calls[0][0]).rejects.toBe(error)
      expect(request().auth).toBe(replacement)
      expect(keepAuthAlive).toHaveBeenCalledTimes(2)
    } finally {
      clock.mockRestore()
    }
  })

  it('reuses one auth instance per deployment, database and auth settings', () => {
    const database = createDatabase({ url: 'file::memory:' })
    const deploymentServices = {
      accessPolicy: undefined,
      emailProvider: undefined,
      mediaProviderResolver: undefined,
      pluginRoutes: {},
      pluginHandlers: [],
      authExtension: { plugins: [], schema: {} },
      beforeAccountDelete: undefined,
    }
    const environment = {
      BETTER_AUTH_SECRET: 'a-secure-auth-secret-with-32-characters',
      BETTER_AUTH_URL: 'https://app.pagescms.org',
      DATABASE_URL: 'file::memory:',
    }
    const create = (env: Record<string, string>) =>
      createRequestServices(env, new Headers(), {
        database,
        cacheDatabase: database,
        deploymentServices,
      }).auth
    expect(create(environment)).toBe(create(environment))
    expect(
      create({
        ...environment,
        BETTER_AUTH_SECRET:
          'rotated-secret-with-at-least-thirty-two-characters',
      }),
    ).not.toBe(create(environment))
    expect(
      create({ ...environment, BETTER_AUTH_URL: 'https://other.example' }),
    ).not.toBe(create(environment))
    expect(
      createRequestServices(environment, new Headers(), {
        database,
        cacheDatabase: database,
      }).auth,
    ).not.toBe(create(environment))
  })
})
