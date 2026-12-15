import dns from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'

export const BLOCKED_ADDRESS = 'Links to private or local addresses are not allowed'
export const FETCH_FAILED = 'Could not load that page'
export const NOT_HTML = 'That link is not a web page'

export const MAX_PAGE_BYTES = 3 * 1024 * 1024
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const TIMEOUT_MS = 10_000
const MAX_REDIRECTS = 5
const USER_AGENT = 'Mozilla/5.0 (compatible; RecipesImport/1.0)'

const blocked = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of [
  ['::', 96],
  ['::ffff:0:0:0', 96],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2002::', 16],
  ['fe80::', 10],
  ['fec0::', 10],
  ['fc00::', 7],
  ['ff00::', 8],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv6')
}

export function isPublicAddress(address: string) {
  const family = isIP(address)
  if (family === 0) return false
  return !blocked.check(address, family === 4 ? 'ipv4' : 'ipv6')
}

export type FetchDeps = {
  fetch?: (url: string, init: RequestInit) => Promise<Response>
  lookup?: (hostname: string) => Promise<string[]>
}

async function lookupAll(hostname: string) {
  return (await dns.lookup(hostname, { all: true })).map((entry) => entry.address)
}

async function hostError(url: URL, lookup: (hostname: string) => Promise<string[]>) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return BLOCKED_ADDRESS
  if (url.port) return BLOCKED_ADDRESS
  const host = url.hostname.replace(/^\[(.*)\]$/, '$1')
  const addresses = isIP(host) ? [host] : await lookup(host)
  return addresses.length > 0 && addresses.every(isPublicAddress) ? undefined : BLOCKED_ADDRESS
}

async function openPublic(
  url: string,
  accept: string,
  { fetch = globalThis.fetch, lookup = lookupAll }: FetchDeps,
  signal: AbortSignal
) {
  let current = new URL(url)
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const error = await hostError(current, lookup)
    if (error) return { error }
    const response = await fetch(current.href, {
      redirect: 'manual',
      signal,
      headers: { accept, 'user-agent': USER_AGENT },
    })
    const location = response.headers.get('location')
    if (response.status < 300 || response.status >= 400 || !location) {
      return response.ok ? { response, url: current.href } : { error: FETCH_FAILED }
    }
    current = new URL(location, current)
  }
  return { error: FETCH_FAILED }
}

async function readCapped(response: Response, maxBytes: number) {
  if (Number(response.headers.get('content-length')) > maxBytes) return null
  if (!response.body) return Buffer.alloc(0)
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return Buffer.concat(chunks)
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
}

function decodeText(body: Buffer, contentType: string) {
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(charset).decode(body)
  } catch {
    return new TextDecoder().decode(body)
  }
}

export async function fetchPage(url: string, deps: FetchDeps = {}) {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  try {
    const opened = await openPublic(url, 'text/html,application/xhtml+xml', deps, signal)
    if (opened.error !== undefined) return { error: opened.error }
    const contentType = opened.response.headers.get('content-type') ?? ''
    if (!/^\s*(text\/html|application\/xhtml\+xml)\b/i.test(contentType)) return { error: NOT_HTML }
    const body = await readCapped(opened.response, MAX_PAGE_BYTES)
    if (!body) return { error: FETCH_FAILED }
    return { html: decodeText(body, contentType), url: opened.url }
  } catch {
    return { error: FETCH_FAILED }
  }
}

export async function fetchImage(url: string, deps: FetchDeps = {}) {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  try {
    const opened = await openPublic(url, 'image/*', deps, signal)
    if (opened.error !== undefined) return null
    if (!/^\s*image\//i.test(opened.response.headers.get('content-type') ?? '')) return null
    return await readCapped(opened.response, MAX_IMAGE_BYTES)
  } catch {
    return null
  }
}
