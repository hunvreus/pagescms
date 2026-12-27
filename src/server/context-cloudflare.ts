import { env, waitUntil } from 'cloudflare:workers'

import {
  createDeploymentServices,
  createRequestServices,
  createRequestServicesAccessor,
} from '#/server/context'
import { createD1Database } from '#/server/db/core'
import { parseCachePolicy } from '#/server/cache/policy'
import { parseRuntimeConfiguration } from '#/server/runtime-config'

const environment = env as unknown as Record<string, unknown>
function initializeServices() {
  const applicationBinding = environment.DATABASE
  if (!applicationBinding) throw new Error('DATABASE D1 binding is required')
  const cacheBinding = environment.CACHE_DATABASE ?? applicationBinding
  const database = createD1Database(applicationBinding as D1Database)
  const cacheDatabase =
    cacheBinding === applicationBinding
      ? database
      : createD1Database(cacheBinding as D1Database)
  const deploymentServices = createDeploymentServices(environment)
  const runtimeConfiguration = parseRuntimeConfiguration(environment)
  const cacheSettings = parseCachePolicy(environment)
  return {
    database,
    cacheDatabase,
    deploymentServices,
    runtimeConfiguration,
    cacheSettings,
  }
}

// Cloudflare's deployment validation can evaluate modules without bindings.
let services = environment.DATABASE ? initializeServices() : undefined

export function createRequestServicesForRequest(
  request: Request,
  responseHeaders?: Headers,
) {
  const {
    database,
    cacheDatabase,
    deploymentServices,
    runtimeConfiguration,
    cacheSettings,
  } = (services ??= initializeServices())
  return createRequestServices(environment, request.headers, {
    database,
    cacheDatabase,
    deploymentServices,
    runtimeConfiguration,
    cacheSettings,
    responseHeaders,
    keepAuthAlive: waitUntil,
    authClientIpHeader: 'cf-connecting-ip',
    waitUntil,
  })
}

export function createRequestServicesAccessorForRequest(
  request: Request,
  responseHeaders?: Headers,
) {
  return createRequestServicesAccessor(() =>
    createRequestServicesForRequest(request, responseHeaders),
  )
}

export function getPluginHandlers() {
  return (services ??= initializeServices()).deploymentServices.pluginHandlers
}

export function getPublicBaseUrl() {
  return (services ??= initializeServices()).runtimeConfiguration.auth.baseUrl
}

export const staticAssets = environment.ASSETS as Fetcher | undefined
