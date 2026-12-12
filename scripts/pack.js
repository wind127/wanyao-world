// Bundle only the player files from the verified commit. Never collect a
// browser profile, local saves, dependencies or an entire output directory.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const git = (...args) => execFileSync('git', args, { windowsHide: true, maxBuffer: 16 * 1024 * 1024 })
const ref = git('rev-parse', '--verify', 'HEAD').toString().trim()
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('请使用正式版版本号')
const files = [
  'index.html', '开始游玩.txt', 'docs/ferry-shop.json', 'docs/ten-years.json',
  'eval/reports/index.html', 'eval/reports/blind.html'
]
for (const path of [...files, 'package.json', 'eval/reports/current.json', 'eval/reports/holdout.json']) {
  if (!git('show', ref + ':' + path).equals(readFileSync(path))) {
    throw Error(path + ' 与当前提交不一致，请先核对已验收的版本')
  }
}
const name = 'wanyao-world-' + version
const zip = git('archive', '--format=zip', '--prefix=' + name + '/', ref, '--', ...files)
const digest = createHash('sha256').update(zip).digest('hex')
mkdirSync('dist', { recursive: true })
writeFileSync('dist/' + name + '.zip', zip)
writeFileSync('dist/' + name + '.zip.sha256', digest + '  ' + name + '.zip\n')
console.log('dist/' + name + '.zip', ref, digest)
