import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAst } from 'vite'

// The Docker runtime needs only the packages reachable from the runtime entry
// and the server bundle, not the full build toolchain in package.json.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const builtins = new Set(builtinModules)
const scanned = new Set()
const packages = new Set()

function packageName(specifier) {
  return specifier.startsWith('@')
    ? specifier.split('/').slice(0, 2).join('/')
    : specifier.split('/')[0]
}

function addSpecifier(specifier, file) {
  if (specifier.startsWith('.')) {
    const target = resolve(dirname(file), specifier)
    if (existsSync(target)) scan(target)
    return
  }
  if (
    specifier.startsWith('/') ||
    specifier.startsWith('node:') ||
    specifier.startsWith('virtual:') ||
    builtins.has(specifier)
  )
    return
  packages.add(packageName(specifier))
}

function scan(file) {
  if (scanned.has(file)) return
  scanned.add(file)
  const ast = parseAst(readFileSync(file, 'utf8'))
  walk(ast, file)
}

function walk(node, file) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) walk(item, file)
    return
  }
  if (
    node.type === 'ImportDeclaration' ||
    node.type === 'ExportNamedDeclaration' ||
    node.type === 'ExportAllDeclaration'
  ) {
    if (typeof node.source?.value === 'string')
      addSpecifier(node.source.value, file)
  } else if (node.type === 'ImportExpression') {
    if (
      node.source?.type === 'Literal' &&
      typeof node.source.value === 'string'
    )
      addSpecifier(node.source.value, file)
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key === 'range') continue
    walk(value, file)
  }
}

scan(join(root, 'dist/package/runtime-entry.mjs'))
scan(join(root, 'dist/server/server.js'))

const dependencies = {}
for (const name of [...packages].sort()) {
  if (!manifest.dependencies?.[name])
    throw new Error(
      `Runtime dependency ${name} is not declared in package.json`,
    )
  const installed = JSON.parse(
    readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8'),
  )
  dependencies[name] = installed.version
}

const output = join(root, 'dist/runtime')
mkdirSync(output, { recursive: true })
writeFileSync(
  join(output, 'package.json'),
  `${JSON.stringify(
    {
      name: 'pagescms-runtime',
      private: true,
      type: 'module',
      engines: manifest.engines,
      dependencies,
    },
    null,
    2,
  )}\n`,
)
writeFileSync(join(output, '.npmrc'), 'auto-install-peers=false\n')
