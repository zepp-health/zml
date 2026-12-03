export const fileSystem = {
  readFile(path, opt) {
    return fs.readFile(path, opt)
  },
  writeFile(path, data, opt) {
    return fs.writeFile(path, data, opt)
  },
  onInputFile(cb) {
    if (typeof fs !== 'undefined') fs.on('inputFile', cb)
    return this
  },
  offInputFile(cb) {
    if (typeof fs !== 'undefined') fs.off('inputFile', cb)
    return this
  },
}
