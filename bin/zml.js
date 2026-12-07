#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)

function help() {
  console.log(`zml - ZML CLI

Usage:
  zml --skill    Print the skill guide for AI agents
  zml --help     Show this help
  zml --version  Show the CLI version`)
}

async function main() {
  const flag = args[0]
  if (flag === '--version' || flag === '-V') {
    const pkg = JSON.parse(
      await readFile(resolve(root, 'package.json'), 'utf8'),
    )
    console.log(pkg.version)
    return
  }
  if (flag === '--skill') {
    process.stdout.write(await readFile(resolve(root, 'SKILL.md'), 'utf8'))
    return
  }
  help()
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
