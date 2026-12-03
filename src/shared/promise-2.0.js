import es6Promise from 'es6-promise'

if (typeof globalThis.Promise?.prototype?.finally !== 'function') {
  globalThis.Promise = es6Promise
}
export const Promise = globalThis.Promise
