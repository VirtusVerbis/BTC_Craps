/**
 * Generate MCP Registry domain auth proof (Ed25519) for bitcoinmidnight.com.
 * Writes public proof files only; private key stays in .registry/ (gitignored).
 */
import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const registryDir = join(root, '.registry')
const domain = 'bitcoinmidnight.com'

mkdirSync(registryDir, { recursive: true })

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const pubDer = publicKey.export({ type: 'spki', format: 'der' })
const privDer = privateKey.export({ type: 'pkcs8', format: 'der' })
const rawPub = pubDer.subarray(pubDer.length - 32)
const rawPriv = privDer.subarray(privDer.length - 32)

const p = rawPub.toString('base64')
const proof = `v=MCPv1; k=ed25519; p=${p}`
const privateKeyHex = rawPriv.toString('hex')

const webWellKnown = join(root, '..', 'web', 'public', '.well-known')
mkdirSync(webWellKnown, { recursive: true })
writeFileSync(join(webWellKnown, 'mcp-registry-auth'), proof + '\n', 'utf8')

writeFileSync(
  join(registryDir, 'CLOUDFLARE_DNS.txt'),
  [
    `Add this TXT record on apex ${domain} (Cloudflare DNS, Name @):`,
    '',
    proof,
    '',
    `Full zone line (reference):`,
    `${domain}. IN TXT "${proof}"`,
    '',
  ].join('\n'),
  'utf8'
)

writeFileSync(
  join(registryDir, 'login-commands.ps1'),
  [
    '# Run from agent-mcp after DNS TXT propagates OR after web deploy serves HTTP proof.',
    '$pub = "$env:USERPROFILE\\tools\\mcp-publisher\\mcp-publisher.exe"',
    '$key = "' + privateKeyHex + '"',
    '',
    '# DNS (TXT on @):',
    '& $pub login dns --domain ' + domain + ' --private-key $key',
    '',
    '# HTTP (https://bitcoinmidnight.com/.well-known/mcp-registry-auth):',
    '# & $pub login http --domain ' + domain + ' --private-key $key',
    '',
    'cd ' + root,
    '& $pub validate',
    '& $pub publish',
    '',
  ].join('\n'),
  'utf8'
)

console.log('Public proof (also in web/public/.well-known/mcp-registry-auth):')
console.log(proof)
console.log('')
console.log('DNS instructions:', join(registryDir, 'CLOUDFLARE_DNS.txt'))
console.log('Login script (contains PRIVATE key):', join(registryDir, 'login-commands.ps1'))
console.log('Do not commit .registry/ — already gitignored.')