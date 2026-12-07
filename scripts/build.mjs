import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { rolldown, watch } from 'rolldown'
import { targets } from './targets.mjs'

const require = createRequire(import.meta.url)
const es6PromiseEsm = require.resolve('es6-promise/lib/es6-promise.js')

function resolvePlugin(aliases) {
  const map = aliases
    ? new Map(aliases.map(({ find, replacement }) => [find, replacement]))
    : null
  return {
    name: 'zml-resolve',
    resolveId(source, importer) {
      if (source === 'es6-promise') {
        return es6PromiseEsm
      }
      if (map && importer) {
        const replacement = map.get(source)
        if (replacement) {
          return resolve(dirname(importer), replacement)
        }
      }
      return null
    },
  }
}

export function createInputOptions(target, { prod = process.env.NODE_ENV === 'production' } = {}) {
  const define = {
    __PROD__: prod ? 'true' : 'false',
  }
  if (target.replaceDebug || target.apiLevel) {
    define.__DEBUG__ = prod ? 'undefined' : 'true'
  }
  if (target.apiLevel) {
    define.__API_LEVEL__ = JSON.stringify(target.apiLevel)
  }

  return {
    input: target.input,
    platform: 'browser',
    plugins: [resolvePlugin(target.aliases)],
    optimization: {
      inlineConst: true,
    },
    treeshake: {
      propertyReadSideEffects: false,
      unknownGlobalSideEffects: false,
    },
    transform: {
      target: 'es2022',
      define,
    },
  }
}

function createOutputOptions(target, { prod = process.env.NODE_ENV === 'production' } = {}) {
  return {
    file: target.output,
    format: 'es',
    minify: prod
      ? {
          compress: {
            target: 'es2015',
            dropConsole: true,
          },
        }
      : false,
  }
}

async function runBuild(prod) {
  const start = performance.now()
  const outDirs = new Set(targets.map((target) => dirname(target.output)))
  await Promise.all([...outDirs].map((dir) => mkdir(dir, { recursive: true })))
  await Promise.all(
    targets.map(async (target) => {
      const bundle = await rolldown(createInputOptions(target, { prod }))
      try {
        await bundle.write(createOutputOptions(target, { prod }))
      } finally {
        await bundle.close()
      }
    }),
  )
  const elapsed = (performance.now() - start).toFixed(0)
  const mode = prod ? 'production' : 'debug'
  console.log(`Built ${targets.length} targets (${mode}) in ${elapsed}ms`)
}

function runWatch() {
  const watchConfigs = targets.map((target) => ({
    ...createInputOptions(target, { prod: false }),
    output: createOutputOptions(target, { prod: false }),
  }))

  let batchStart = performance.now()
  let builtCount = 0
  const watcher = watch(watchConfigs)

  watcher.on('event', (event) => {
    if (event.code === 'START') {
      batchStart = performance.now()
      builtCount = 0
    } else if (event.code === 'BUNDLE_END') {
      builtCount++
      event.result?.close?.()
    } else if (event.code === 'END') {
      const elapsed = (performance.now() - batchStart).toFixed(0)
      console.log(`[watch] Built ${builtCount} targets in ${elapsed}ms. Watching for changes...`)
    } else if (event.code === 'ERROR') {
      console.error('[watch] Build error:', event.error)
    }
  })

  const shutdown = async () => {
    await watcher.close()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isMain) {
  const isProd = process.env.NODE_ENV === 'production'
  const isWatch = process.argv.includes('--watch') || process.argv.includes('-w')
  if (isWatch) {
    runWatch()
  } else {
    await runBuild(isProd)
  }
}
