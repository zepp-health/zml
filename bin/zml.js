#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const flag = process.argv[2]

function help() {
  console.log(`Usage: npx @zeppos/zml <option>

Options:
  --skill        Print the AI agent skill (SKILL.md)
  -h, --help     Show help
  -v, --version  Show version`)
}

async function main() {
  if (flag === '--version' || flag === '-v' || flag === '-V') {
    const { version } = JSON.parse(
      await readFile(resolve(root, 'package.json'), 'utf8'),
    )
    console.log(version)
    return
  }
  if (flag === '--skill') {
    process.stdout.write(await readFile(resolve(root, 'SKILL.md'), 'utf8'))
    return
  }
  if (!flag || flag === '--help' || flag === '-h') {
    help()
    return
  }
  console.error(`Unknown option: ${flag}`)
  help()
  process.exitCode = 1
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
