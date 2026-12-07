const baseDist = 'dist/base/'
const dist1 = 'dist/1.0/'
const dist2 = 'dist/2.0/'
const dist3 = 'dist/3.0/'

const device3Aliases = [
  { find: './promise.ts', replacement: './promise-3.0.ts' },
  { find: './event.ts', replacement: './device-event-3.0.ts' },
  { find: './setTimeout.ts', replacement: './device-setTimeout-3.0.ts' },
  { find: './buffer.ts', replacement: './buffer-3.0.ts' },
]

/**
 * Single source of truth for all ZML build targets.
 * Shared by `scripts/build.mjs` and `test/build-entries.test.js`.
 */
export const targets = [
  // file-pipeline
  ...['page', 'side'].map((host) => ({
    input: `src/core/file-pipeline/${host}.ts`,
    output: `dist/file-pipeline/${host}.js`,
  })),

  // kpay
  ...['app', 'page', 'side'].map((host) => ({
    input: `src/core/kpay/${host}.ts`,
    output: `dist/kpay/${host}.js`,
  })),

  // metrics
  {
    input: 'src/core/device/metrics/index.ts',
    output: 'dist/metrics.js',
    apiLevel: '3.0',
    replaceDebug: true,
  },

  // zml 3.0 entries
  {
    input: 'src/core/device/zml-app.ts',
    output: 'dist/zml-app.js',
    apiLevel: '3.0',
    replaceDebug: true,
    aliases: device3Aliases,
  },
  {
    input: 'src/core/device/zml-page.ts',
    output: 'dist/zml-page.js',
    apiLevel: '3.0',
    replaceDebug: true,
    aliases: device3Aliases,
  },
  {
    input: 'src/core/side/zml-side-service.ts',
    output: 'dist/zml-side.js',
    apiLevel: '3.0',
    replaceDebug: true,
  },

  // base entries (1.0)
  {
    input: 'src/core/device/base-app.ts',
    output: `${baseDist}base-app.js`,
    apiLevel: '1.0',
    replaceDebug: true,
  },
  {
    input: 'src/core/device/base-page.ts',
    output: `${baseDist}base-page.js`,
    apiLevel: '1.0',
    replaceDebug: true,
  },
  {
    input: 'src/core/side/base-side-service.ts',
    output: `${baseDist}base-side.js`,
    apiLevel: '1.0',
    replaceDebug: true,
  },

  // app-service & qs (3.0)
  {
    input: 'src/core/device/app-service/app-plugin.ts',
    output: `${dist3}module/app-service/plugin/app.js`,
    apiLevel: '3.0',
    replaceDebug: true,
  },
  {
    input: 'src/core/device/app-service/page-plugin.ts',
    output: `${dist3}module/app-service/plugin/page.js`,
    apiLevel: '3.0',
    replaceDebug: true,
  },
  {
    input: 'src/core/device/app-service/service-plugin.ts',
    output: `${dist3}module/app-service/plugin/app-service.js`,
    apiLevel: '3.0',
    replaceDebug: true,
  },
  {
    input: 'src/core/common/qs.ts',
    output: `${dist3}module/qs/index.js`,
    replaceDebug: true,
  },

  // messaging 1.0 / 2.0 / 3.0
  {
    input: 'src/core/device/messaging/app-plugin.ts',
    output: `${dist1}module/messaging/plugin/app.js`,
    apiLevel: '1.0',
    replaceDebug: true,
    aliases: [
      { find: './setTimeout.ts', replacement: './device-setTimeout-1.0.ts' },
      { find: './promise.ts', replacement: './promise-1.0.ts' },
      { find: './buffer.ts', replacement: './buffer-1.0.ts' },
    ],
  },
  {
    input: 'src/core/device/messaging/app-plugin.ts',
    output: `${dist2}module/messaging/plugin/app.js`,
    apiLevel: '2.0',
    replaceDebug: true,
    aliases: [
      { find: './setTimeout.ts', replacement: './device-setTimeout-2.0.ts' },
      { find: './promise.ts', replacement: './promise-2.0.ts' },
      { find: './buffer.ts', replacement: './buffer-2.0.ts' },
    ],
  },
  {
    input: 'src/core/device/messaging/app-plugin.ts',
    output: `${dist3}module/messaging/plugin/app.js`,
    apiLevel: '3.0',
    replaceDebug: true,
    aliases: [
      { find: './setTimeout.ts', replacement: './device-setTimeout-3.0.ts' },
      { find: './promise.ts', replacement: './promise-3.0.ts' },
      { find: './event.ts', replacement: './device-event-3.0.ts' },
      { find: './buffer.ts', replacement: './buffer-3.0.ts' },
    ],
  },
  {
    input: 'src/core/device/messaging/page-plugin.ts',
    output: `${dist1}module/messaging/plugin/page.js`,
    apiLevel: '1.0',
    replaceDebug: true,
    aliases: [
      { find: './promise.ts', replacement: './promise-1.0.ts' },
      { find: './setTimeout.ts', replacement: './device-setTimeout-1.0.ts' },
    ],
  },
  {
    input: 'src/core/device/messaging/page-plugin.ts',
    output: `${dist2}module/messaging/plugin/page.js`,
    apiLevel: '2.0',
    replaceDebug: true,
    aliases: [
      { find: './promise.ts', replacement: './promise-2.0.ts' },
      { find: './setTimeout.ts', replacement: './device-setTimeout-2.0.ts' },
    ],
  },
  {
    input: 'src/core/device/messaging/page-plugin.ts',
    output: `${dist3}module/messaging/plugin/page.js`,
    apiLevel: '3.0',
    replaceDebug: true,
    aliases: [
      { find: './promise.ts', replacement: './promise-3.0.ts' },
      { find: './setTimeout.ts', replacement: './device-setTimeout-3.0.ts' },
    ],
  },
  ...['1.0', '2.0', '3.0'].map((level) => ({
    input: 'src/core/side/messaging/messaging-plugin.ts',
    output: `dist/${level}/module/messaging/plugin/side.js`,
    apiLevel: level,
    replaceDebug: true,
  })),

  // global 3.0
  ...['app', 'page'].map((host) => ({
    input: `src/core/device/global/${host}-plugin.ts`,
    output: `${dist3}module/global/plugin/${host}.js`,
  })),

  // disposable 3.0
  {
    input: 'src/core/device/disposable/index.ts',
    output: `${dist3}module/disposable/index.js`,
    apiLevel: '3.0',
    replaceDebug: true,
  },
  {
    input: 'src/core/device/disposable/app-plugin.ts',
    output: `${dist3}module/disposable/plugin/app.js`,
    apiLevel: '3.0',
    replaceDebug: true,
  },
  {
    input: 'src/core/device/disposable/page-plugin.ts',
    output: `${dist3}module/disposable/plugin/page.js`,
    apiLevel: '3.0',
    replaceDebug: true,
  },
]
