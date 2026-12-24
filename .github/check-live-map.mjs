// live.ts lights the network map that look.ts draws. A shader file can import nothing, so it
// holds a copy of the map, as points from each map's own window corner: this fails when the
// two differ. Run from the repository's root.
import { readFileSync } from 'node:fs'

const read = name => readFileSync(`plugins/netrunner/hooks/${name}`, 'utf8')
const look = read('look.ts')
const live = read('live.ts')

const map = name => {
  const body = new RegExp(`const ${name}: NetMap = \\{([^}]*)\\}`).exec(look)[1]
  return Object.fromEntries([...body.matchAll(/(\w): \[(\d+), (\d+)\]/g)].map(m => [m[1], [Number(m[2]), Number(m[3])]]))
}
const links = name => [...new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(look)[1].matchAll(/'(\w)(\w)'/g)].map(m => [m[1], m[2]])
const table = name => JSON.parse(new RegExp(`const ${name} = table\\((\\[[\\s\\S]*?\\])\\)`).exec(live)[1].replace(/,(\s*\])/g, '$1'))

let bad = 0
const same = (what, a, b) => {
  const rows = list => list.map(r => r.join()).sort().join(' ')
  const ok = a.length > 0 && rows(a) === rows(b)
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`)
  if (!ok) bad++
}
for (const [name, to] of [['TR', ([x, y]) => [1600 - x, y]], ['BL', ([x, y]) => [x, 1000 - y]]]) {
  const m = map(name)
  same(`${name} links`, table(name), links(`${name}_LINKS`).map(([a, b]) => [...to(m[a]), ...to(m[b])]))
  same(`${name} nodes`, table(`${name}_NODES`), Object.values(m).map(to))
}
process.exit(bad ? 1 : 0)
