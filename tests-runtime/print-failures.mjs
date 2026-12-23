import { existsSync, readFileSync } from 'node:fs'

const REPORT_PATH = 'test-results/playwright-report.json'

function escapeAnnotation(value) {
  return String(value)
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A')
    .slice(0, 6000)
}

function printError(title, error) {
  const message = typeof error === 'object' && error !== null && 'message' in error
    ? error.message
    : error
  console.log(`::error::${escapeAnnotation(`${title}: ${String(message)}`)}`)
}

function visitSuite(suite) {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      for (const result of test.results ?? []) {
        if (result.status === 'passed' || result.status === 'skipped') {
          continue
        }
        for (const error of result.errors ?? []) {
          printError(spec.title, error)
        }
      }
    }
  }
  for (const child of suite.suites ?? []) {
    visitSuite(child)
  }
}

if (!existsSync(REPORT_PATH)) {
  console.log(`::error::Playwright JSON raporu bulunamadı: ${REPORT_PATH}`)
} else {
  try {
    const report = JSON.parse(readFileSync(REPORT_PATH, 'utf8'))
    for (const suite of report.suites ?? []) {
      visitSuite(suite)
    }
    for (const error of report.errors ?? []) {
      printError('Playwright raporu', error)
    }
  } catch (error) {
    printError('Playwright JSON raporu okunamadı', error)
  }
}
