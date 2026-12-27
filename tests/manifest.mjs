import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const directory = new URL('../extension/', import.meta.url)
const read = (file) => readFileSync(new URL(file, directory), 'utf8')
const manifest = JSON.parse(read('manifest.json'))
assert.equal(manifest.manifest_version, 3)
assert.deepEqual(manifest.permissions, ['nativeMessaging'])
for (const key of [
  'host_permissions',
  'optional_host_permissions',
  'externally_connectable',
  'key',
  'optional_permissions',
  'update_url',
]) {
  assert.equal(manifest[key], undefined)
}
const files = new Set([
  manifest.background.service_worker,
  'manifest.json',
  'connect.html',
  'connect.js',
  'setup.js',
  'setup.css',
  'bike.svg',
  'sensors.js',
  'trip.js',
  'gears.js',
])
for (const entry of manifest.content_scripts) {
  assert.deepEqual(entry.matches, ['https://bikenyc.netlify.app/*'])
  assert(!entry.all_frames)
  for (const name of entry.js) files.add(name)
}
const contents = readdirSync(directory).filter(
  (name) => name !== '.DS_Store' && !name.startsWith('._'),
)
assert.deepEqual(contents.sort(), [...files, 'icons'].sort())
assert.deepEqual(manifest.icons, manifest.action.default_icon)
const iconFiles = readdirSync(new URL('icons/', directory))
  .filter((name) => name.endsWith('.png'))
  .map((name) => 'icons/' + name)
assert.deepEqual(iconFiles.sort(), Object.values(manifest.icons).sort())
for (const size of [16, 24, 32, 48, 128]) {
  const pixels = readFileSync(new URL(manifest.icons[size], directory))
  assert.equal(pixels.toString('ascii', 1, 4), 'PNG')
  assert.equal(pixels.readUInt32BE(16), size)
  assert.equal(pixels.readUInt32BE(20), size)
}
for (const file of files) {
  const code = read(file)
  assert.doesNotMatch(
    code,
    /(?:\bfetch\s*\(|\bXMLHttpRequest\b|\bsendBeacon\b|\bWebSocket\b|chrome-extension:\/\/[a-p]{32}|\/Users\/[^/]+\/)/,
  )
}
assert.match(read('connect.js'), /connectNative\('org\.zwiftinny\.bridge'\)/)
assert.match(read('connect.html'), /<html lang="en">/)
assert.match(read('hud.js'), /data-id="mph"/)
console.log('OK · site scope, permissions, extension files, bridge name and local-only checks')

const setup = read('connect.html')
assert.match(setup, /<title>Zwift in NY · Ride setup<\/title>/)
const updates = setup.match(/<a\s[^>]*>Check for updates\b/)?.[0]
assert(updates?.includes('href="https://github.com/hgeissmann/zwift-in-NY/releases/latest"'))
assert(updates.includes('target="_blank"') && updates.includes('rel="noopener noreferrer"'))
assert.doesNotMatch(setup, /rel="(?:prefetch|preload|prerender|preconnect|dns-prefetch)"|\sping=/i)
assert.match(setup, /Install\.command/)
const connect = read('connect.js')
assert(connect.includes("getElementById('version').textContent"))
assert(connect.includes('chrome.runtime.getManifest().version'))
assert(connect.includes("getElementById('install').textContent = chrome.runtime.id"))
console.log('OK · manual release link, current version and local installer hint')
for (const size of [16, 32]) {
  const icon = manifest.icons[size]
  assert(setup.includes(`rel="icon" type="image/png" sizes="${size}x${size}" href="${icon}"`))
}
const ids = [...setup.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])
assert.equal(ids.length, new Set(ids).size)
const tabs = [...setup.matchAll(/<button[^>]*role="tab"[^>]*>/g)]
assert.equal(tabs.length, 5)
assert.equal(tabs.filter(([tag]) => tag.includes('aria-selected="true"')).length, 1)
for (const [tab] of tabs) {
  const panelId = tab.match(/aria-controls="([^"]+)"/)[1]
  const tabId = tab.match(/id="([^"]+)"/)[1]
  const panel = setup.match(new RegExp('<section[^>]*id="' + panelId + '"[^>]*>'))[0]
  assert(panel.includes('role="tabpanel"') && panel.includes('aria-labelledby="' + tabId + '"'))
  assert.equal(panel.includes('hidden'), !tab.includes('aria-selected="true"'))
}
assert(setup.includes('href="setup.css"') && setup.includes('src="bike.svg"'))
assert.doesNotMatch(read('bike.svg'), /<script|<foreignObject|href="(?!#)/i)
assert.doesNotMatch(read('setup.css'), /@import|url\s*\(/i)
assert(read('hud.js').includes("connectionLabel('Reload game')"))
console.log('OK · setup title, tab icons and English reload label')
