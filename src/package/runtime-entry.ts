#!/usr/bin/env node
// The published container's entrypoint. Keep this import graph free of Vite and
// package configuration so the image can install only runtime dependencies.
import { migratePackage } from './migrate'
import { serveNode } from './serve'

const command = process.argv[2] ?? 'start'
const port = Number(process.env.PORT || 3000)
const host = process.env.HOST?.trim() || '0.0.0.0'

if (command === 'migrate') {
  for (const step of await migratePackage({ target: 'node' }))
    console.log(`${step.database}: ${step.source} (${step.journal})`)
} else if (command === 'start') {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('PORT must be between 1 and 65535')
  await serveNode({ port, host })
} else {
  throw new Error('Unknown command. Use start or migrate.')
}
