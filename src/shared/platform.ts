export function isHmAppDefined(): boolean {
  return typeof hmApp !== 'undefined'
}

export function isZeppOS1(): boolean {
  return isZeppOS() && isAPILevel1()
}

export function isZeppOS2(): boolean {
  return isZeppOS() && isAPILevel2()
}

export function isAPILevel1(): boolean {
  return isHmAppDefined()
}

export function isAPILevel2(): boolean {
  return typeof __$$R$$__ !== 'undefined'
}

export function isZeppOS(): boolean {
  return isAPILevel1() || isAPILevel2()
}

export function isSideService(): boolean {
  return typeof messaging !== 'undefined'
}

let _r: ZosRequire

if (typeof __$$R$$__ !== 'undefined') {
  _r = __$$R$$__
} else {
  _r = ((_name: string) => ({})) as unknown as ZosRequire
}

export { _r }
