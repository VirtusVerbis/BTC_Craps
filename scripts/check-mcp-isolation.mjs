import { execSync } from 'node:child_process'

const diff = execSync('git diff --name-only HEAD', { encoding: 'utf8' })
const files = diff.split('\n').filter(Boolean)
const bad = files.filter((f) => f.startsWith('web/src/'))
if (bad.length > 0) {
  console.error('MCP isolation: unexpected changes under web/src/:')
  bad.forEach((f) => console.error(' ', f))
  process.exit(1)
}
console.log('MCP isolation: no web/src changes in diff.')