import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BLOCKED_ADDRESS,
  FETCH_FAILED,
  fetchImage,
  fetchPage,
  isPublicAddress,
  MAX_IMAGE_BYTES,
  MAX_PAGE_BYTES,
  NOT_HTML,
} from './safe-fetch'

describe('isPublicAddress', () => {
  it.each([
    '93.184.216.34',
    '8.8.8.8',
    '1.1.1.1',
    '172.15.255.255',
    '172.32.0.1',
    '100.63.255.255',
    '100.128.0.1',
    '192.169.0.1',
    '169.255.0.1',
    '2606:4700:4700::1111',
    '2a00:1450:4001:81a::200e',
    '::ffff:93.184.216.34',
    '198.17.255.255',
    '198.20.0.1',
    '192.0.1.1',
  ])('allows the public address %s', (address) => {
    expect(isPublicAddress(address)).toBe(true)
  })

  it.each([
    ['loopback', '127.0.0.1'],
    ['loopback range end', '127.255.255.254'],
    ['private 10/8', '10.0.0.1'],
    ['private 10/8 end', '10.255.255.255'],
    ['private 172.16/12 start', '172.16.0.1'],
    ['private 172.16/12 end', '172.31.255.255'],
    ['private 192.168/16', '192.168.1.10'],
    ['link-local', '169.254.169.254'],
    ['CGNAT start', '100.64.0.1'],
    ['CGNAT end', '100.127.255.255'],
    ['unspecified', '0.0.0.0'],
    ['this network', '0.1.2.3'],
    ['multicast', '224.0.0.1'],
    ['multicast end', '239.255.255.255'],
    ['broadcast', '255.255.255.255'],
    ['IPv6 loopback', '::1'],
    ['IPv6 unspecified', '::'],
    ['IPv6 link-local', 'fe80::1'],
    ['IPv6 link-local range end', 'febf::1'],
    ['IPv6 link-local with a zone', 'fe80::1%eth0'],
    ['IPv6 unique-local fc', 'fc00::1'],
    ['IPv6 unique-local fd', 'fd12:3456:789a::1'],
    ['IPv6 multicast', 'ff02::1'],
    ['IPv4-mapped loopback', '::ffff:127.0.0.1'],
    ['IPv4-mapped private', '::ffff:10.0.0.1'],
    ['IPv4-mapped 192.168', '::ffff:192.168.0.1'],
    ['IPv4-mapped link-local in hex', '::ffff:a9fe:a9fe'],
    ['IPv4-mapped loopback, expanded', '0:0:0:0:0:ffff:7f00:1'],
    ['IPv4-mapped CGNAT', '::ffff:100.64.0.1'],
    ['IPv4-compatible loopback', '::7f00:1'],
    ['IPv4-compatible loopback, dotted', '::127.0.0.1'],
    ['NAT64 loopback', '64:ff9b::7f00:1'],
    ['NAT64 link-local', '64:ff9b::a9fe:a9fe'],
    ['local-use NAT64', '64:ff9b:1::a00:1'],
    ['SIIT translated loopback', '::ffff:0:7f00:1'],
    ['6to4 loopback', '2002:7f00:1::'],
    ['6to4 private', '2002:c0a8:101::1'],
    ['IPv6 site-local', 'fec0::1'],
    ['IPv6 site-local range end', 'feff::1'],
    ['IPv6 discard-only', '100::1'],
    ['benchmarking start', '198.18.0.1'],
    ['benchmarking end', '198.19.255.255'],
    ['IETF protocol assignments', '192.0.0.1'],
  ])('blocks %s (%s)', (_label, address) => {
    expect(isPublicAddress(address)).toBe(false)
  })

  it('rejects text that is not an IP address', () => {
    expect(isPublicAddress('example.com')).toBe(false)
    expect(isPublicAddress('')).toBe(false)
  })
})

type Route = () => Response

function html(body: string, headers: Record<string, string> = {}) {
  return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', ...headers } })
}

function redirect(location: string, status = 302) {
  return new Response(null, { status, headers: { location } })
}

function setup(
  routes: Record<string, Route>,
  addresses: Record<string, string[]> = { 'example.com': ['93.184.216.34'] }
) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async (url) => {
    const route = routes[url]
    return route ? route() : new Response('missing', { status: 404 })
  })
  const lookup = vi.fn(async (hostname: string) => {
    const found = addresses[hostname]
    if (!found) throw new Error(`getaddrinfo ENOTFOUND ${hostname}`)
    return found
  })
  return { fetch, lookup }
}

describe('fetchPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns the page html and its url', async () => {
    const deps = setup({ 'https://example.com/pancakes': () => html('<h1>Pancakes</h1>') })
    expect(await fetchPage('https://example.com/pancakes', deps)).toEqual({
      html: '<h1>Pancakes</h1>',
      url: 'https://example.com/pancakes',
    })
  })

  it('resolves the hostname before fetching', async () => {
    const deps = setup({ 'https://example.com/': () => html('ok') })
    await fetchPage('https://example.com/', deps)
    expect(deps.lookup).toHaveBeenCalledWith('example.com')
  })

  it('blocks a hostname that resolves to a private address', async () => {
    const deps = setup({}, { 'intranet.example': ['10.0.0.5'] })
    expect(await fetchPage('http://intranet.example/', deps)).toEqual({ error: BLOCKED_ADDRESS })
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it('blocks a hostname when any of its addresses is private', async () => {
    const deps = setup({}, { 'mixed.example': ['93.184.216.34', '127.0.0.1'] })
    expect(await fetchPage('http://mixed.example/', deps)).toEqual({ error: BLOCKED_ADDRESS })
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it('blocks localhost', async () => {
    const deps = setup({}, { localhost: ['127.0.0.1', '::1'] })
    expect(await fetchPage('http://localhost:3000/', deps)).toEqual({ error: BLOCKED_ADDRESS })
  })

  it.each([
    'http://127.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://192.168.1.1:8080/admin',
    'http://[::1]/',
    'http://[fd00::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://2130706433/',
    'http://0x7f.0.0.1/',
  ])('blocks the literal private address in %s without a DNS lookup', async (url) => {
    const deps = setup({})
    expect(await fetchPage(url, deps)).toEqual({ error: BLOCKED_ADDRESS })
    expect(deps.lookup).not.toHaveBeenCalled()
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it.each([
    'http://example.com:8080/',
    'https://example.com:8443/',
    'http://example.com:443/',
    'https://example.com:80/',
    'http://93.184.216.34:22/',
  ])('blocks the non-default port in %s', async (url) => {
    const deps = setup({ [url]: () => html('ok') })
    expect(await fetchPage(url, deps)).toEqual({ error: BLOCKED_ADDRESS })
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it.each([
    ['http://example.com:80/', 'http://example.com/'],
    ['https://example.com:443/', 'https://example.com/'],
  ])('allows the default port in %s', async (url, fetched) => {
    const deps = setup({ [fetched]: () => html('ok') })
    expect(await fetchPage(url, deps)).toEqual({ html: 'ok', url: fetched })
  })

  it('blocks a redirect to a non-default port', async () => {
    const deps = setup({ 'https://example.com/': () => redirect('http://example.com:8080/') })
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: BLOCKED_ADDRESS })
    expect(deps.fetch).toHaveBeenCalledTimes(1)
  })

  it('fetches a literal public address without a DNS lookup', async () => {
    const deps = setup({ 'http://93.184.216.34/': () => html('ok') })
    expect(await fetchPage('http://93.184.216.34/', deps)).toMatchObject({ html: 'ok' })
    expect(deps.lookup).not.toHaveBeenCalled()
  })

  it('asks fetch not to follow redirects itself', async () => {
    const deps = setup({ 'https://example.com/': () => html('ok') })
    await fetchPage('https://example.com/', deps)
    expect(deps.fetch.mock.calls[0][1].redirect).toBe('manual')
  })

  it('passes an abort signal to fetch', async () => {
    const deps = setup({ 'https://example.com/': () => html('ok') })
    await fetchPage('https://example.com/', deps)
    expect(deps.fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  })

  it('times out after 10 seconds', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const deps = setup({ 'https://example.com/': () => html('ok') })
    await fetchPage('https://example.com/', deps)
    expect(timeout).toHaveBeenCalledWith(10_000)
  })

  it('reports a fetch that is aborted by the timeout', async () => {
    const deps = setup({})
    deps.fetch.mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'))
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: FETCH_FAILED })
  })

  it('follows a redirect to another public page', async () => {
    const deps = setup(
      {
        'https://example.com/old': () => redirect('https://recipes.example/new', 301),
        'https://recipes.example/new': () => html('moved'),
      },
      { 'example.com': ['93.184.216.34'], 'recipes.example': ['93.184.216.35'] }
    )
    expect(await fetchPage('https://example.com/old', deps)).toEqual({
      html: 'moved',
      url: 'https://recipes.example/new',
    })
  })

  it('resolves a relative redirect against the current page', async () => {
    const deps = setup({
      'https://example.com/a/b': () => redirect('../c'),
      'https://example.com/c': () => html('found'),
    })
    expect(await fetchPage('https://example.com/a/b', deps)).toMatchObject({
      url: 'https://example.com/c',
    })
  })

  it('validates the address of every redirect hop', async () => {
    const deps = setup(
      { 'https://example.com/': () => redirect('http://internal.example/secret') },
      { 'example.com': ['93.184.216.34'], 'internal.example': ['192.168.0.10'] }
    )
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: BLOCKED_ADDRESS })
    expect(deps.fetch).toHaveBeenCalledTimes(1)
  })

  it('blocks a redirect to a literal private address', async () => {
    const deps = setup({
      'https://example.com/': () => redirect('http://169.254.169.254/latest/meta-data/'),
    })
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: BLOCKED_ADDRESS })
    expect(deps.fetch).toHaveBeenCalledTimes(1)
  })

  it('blocks a redirect to a non-http protocol', async () => {
    const deps = setup({ 'https://example.com/': () => redirect('file:///etc/passwd') })
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: BLOCKED_ADDRESS })
  })

  it('follows up to five redirects', async () => {
    const routes: Record<string, Route> = { 'https://example.com/5': () => html('end') }
    for (let i = 0; i < 5; i++) routes[`https://example.com/${i}`] = () => redirect(`/${i + 1}`)
    const deps = setup(routes)
    expect(await fetchPage('https://example.com/0', deps)).toMatchObject({ html: 'end' })
  })

  it('gives up after five redirects', async () => {
    const routes: Record<string, Route> = { 'https://example.com/6': () => html('end') }
    for (let i = 0; i < 6; i++) routes[`https://example.com/${i}`] = () => redirect(`/${i + 1}`)
    const deps = setup(routes)
    expect(await fetchPage('https://example.com/0', deps)).toEqual({ error: FETCH_FAILED })
    expect(deps.fetch).toHaveBeenCalledTimes(6)
  })

  it('reports an error status', async () => {
    const deps = setup({ 'https://example.com/': () => new Response('nope', { status: 500 }) })
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: FETCH_FAILED })
  })

  it('reports a network error', async () => {
    const deps = setup({})
    deps.fetch.mockRejectedValue(new TypeError('fetch failed'))
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: FETCH_FAILED })
  })

  it('reports a hostname that does not resolve', async () => {
    const deps = setup({})
    expect(await fetchPage('https://nowhere.example/', deps)).toEqual({ error: FETCH_FAILED })
  })

  it('rejects a response that is not html', async () => {
    const deps = setup({ 'https://example.com/data': () => Response.json({ recipe: true }) })
    expect(await fetchPage('https://example.com/data', deps)).toEqual({ error: NOT_HTML })
  })

  it('rejects a response without a content type', async () => {
    const deps = setup({ 'https://example.com/': () => new Response(new Uint8Array([1, 2])) })
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: NOT_HTML })
  })

  it('accepts xhtml', async () => {
    const deps = setup({
      'https://example.com/': () =>
        new Response('<html/>', { headers: { 'content-type': 'application/xhtml+xml' } }),
    })
    expect(await fetchPage('https://example.com/', deps)).toMatchObject({ html: '<html/>' })
  })

  it('rejects a page larger than 3 MB', async () => {
    const deps = setup({ 'https://example.com/': () => html('a'.repeat(MAX_PAGE_BYTES + 1)) })
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: FETCH_FAILED })
  })

  it('accepts a page of exactly 3 MB', async () => {
    const deps = setup({ 'https://example.com/': () => html('a'.repeat(MAX_PAGE_BYTES)) })
    const result = await fetchPage('https://example.com/', deps)
    expect(result.html).toHaveLength(MAX_PAGE_BYTES)
  })

  it('rejects a page whose declared length is over the cap', async () => {
    const deps = setup({
      'https://example.com/': () => html('small', { 'content-length': String(MAX_PAGE_BYTES + 1) }),
    })
    expect(await fetchPage('https://example.com/', deps)).toEqual({ error: FETCH_FAILED })
  })

  it('decodes the charset the page declares', async () => {
    const latin1 = new Uint8Array([0x6a, 0x61, 0x6c, 0x61, 0x70, 0x65, 0xf1, 0x6f])
    const deps = setup({
      'https://example.com/': () =>
        new Response(latin1, { headers: { 'content-type': 'text/html; charset=ISO-8859-1' } }),
    })
    expect(await fetchPage('https://example.com/', deps)).toMatchObject({ html: 'jalapeño' })
  })

  it('falls back to utf-8 for an unknown charset', async () => {
    const deps = setup({
      'https://example.com/': () =>
        new Response('jalapeño', { headers: { 'content-type': 'text/html; charset=klingon' } }),
    })
    expect(await fetchPage('https://example.com/', deps)).toMatchObject({ html: 'jalapeño' })
  })
})

describe('fetchImage', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

  function image(body = png) {
    return () => new Response(body, { headers: { 'content-type': 'image/png' } })
  }

  it('returns the image bytes', async () => {
    const deps = setup({ 'https://example.com/cover.png': image() })
    expect(await fetchImage('https://example.com/cover.png', deps)).toEqual(Buffer.from(png))
  })

  it('returns null for a response that is not an image', async () => {
    const deps = setup({ 'https://example.com/cover.png': () => html('<p>nope</p>') })
    expect(await fetchImage('https://example.com/cover.png', deps)).toBeNull()
  })

  it('returns null for a private address', async () => {
    const deps = setup({ 'http://10.0.0.1/cover.png': image() })
    expect(await fetchImage('http://10.0.0.1/cover.png', deps)).toBeNull()
    expect(deps.fetch).not.toHaveBeenCalled()
  })

  it('validates redirect hops', async () => {
    const deps = setup({
      'https://example.com/cover.png': () => redirect('http://127.0.0.1/cover.png'),
      'http://127.0.0.1/cover.png': image(),
    })
    expect(await fetchImage('https://example.com/cover.png', deps)).toBeNull()
    expect(deps.fetch).toHaveBeenCalledTimes(1)
  })

  it('returns null for an image larger than 10 MB', async () => {
    const deps = setup({
      'https://example.com/huge.png': image(new Uint8Array(MAX_IMAGE_BYTES + 1)),
    })
    expect(await fetchImage('https://example.com/huge.png', deps)).toBeNull()
  })

  it('returns null when the download fails', async () => {
    const deps = setup({})
    deps.fetch.mockRejectedValue(new TypeError('fetch failed'))
    expect(await fetchImage('https://example.com/cover.png', deps)).toBeNull()
  })
})
