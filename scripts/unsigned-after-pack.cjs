const { readFile, writeFile } = require('node:fs/promises')
const { join } = require('node:path')

const EXPECTED_VALUES = {
  provider: 'github',
  owner: 'raidenyuri',
  repo: 'Nekomusic'
}

function topLevelValues(lines, key) {
  const prefix = `${key}:`
  return lines
    .filter((line) => line.startsWith(prefix))
    .map((line) => line.slice(prefix.length).trim())
}

function requireSingleValue(lines, key, expected) {
  const values = topLevelValues(lines, key)
  if (values.length !== 1 || values[0] !== expected) {
    throw new Error(`İmzasız update config için tek ve doğru top-level ${key} değeri gerekli.`)
  }
}

function ensureUnsignedUpdateConfig(content) {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')

  for (const [key, expected] of Object.entries(EXPECTED_VALUES)) {
    requireSingleValue(lines, key, expected)
  }
  if (topLevelValues(lines, 'publisherName').length !== 0) {
    throw new Error('İmzasız release config içinde publisherName bulunamaz.')
  }

  const verificationValues = topLevelValues(lines, 'verifyUpdateCodeSignature')
  if (verificationValues.length > 1 || verificationValues.some((value) => value !== 'false')) {
    throw new Error('verifyUpdateCodeSignature yalnızca tek top-level false değeri olabilir.')
  }

  const withoutTrailingLines = normalized.trimEnd()
  if (verificationValues.length === 1) {
    return `${withoutTrailingLines}\n`
  }
  return `${withoutTrailingLines}\nverifyUpdateCodeSignature: false\n`
}

async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') {
    throw new Error('İmzasız update config hook yalnızca Windows için çalışır.')
  }

  // electron-builder 26.18.1 sistem afterPack dinleyicisiyle app-update.yml
  // yazarı; user hook'ları sonra çalışır. Bu dosya yalnızca ayrılmış imzasız
  // config tarafından çağrılır ve NSIS setup paketlenmeden önce işaret ekler.
  const appUpdatePath = join(context.appOutDir, 'resources', 'app-update.yml')
  const content = await readFile(appUpdatePath, 'utf8')
  const updated = ensureUnsignedUpdateConfig(content)
  await writeFile(appUpdatePath, updated, 'utf8')
}

module.exports = afterPack
module.exports.ensureUnsignedUpdateConfig = ensureUnsignedUpdateConfig
