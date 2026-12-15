import { describe, expect, it } from 'vitest'
import { likePattern, localDate, move, nextPath } from './utils'

describe('move', () => {
  it('moves an item one place up', () => {
    expect(move(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b'])
  })

  it('moves an item one place down', () => {
    expect(move(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
  })

  it('moves an item across several places', () => {
    expect(move(['a', 'b', 'c', 'd'], 0, 3)).toEqual(['b', 'c', 'd', 'a'])
  })

  it('does not mutate the original list', () => {
    const list = ['a', 'b']
    move(list, 0, 1)
    expect(list).toEqual(['a', 'b'])
  })
})

describe('likePattern', () => {
  it('wraps the query in wildcards', () => {
    expect(likePattern('oat')).toBe('%oat%')
  })

  it('escapes percent signs', () => {
    expect(likePattern('100%')).toBe('%100\\%%')
  })

  it('escapes underscores', () => {
    expect(likePattern('a_b')).toBe('%a\\_b%')
  })

  it('escapes the escape character', () => {
    expect(likePattern('a\\b')).toBe('%a\\\\b%')
  })
})

describe('localDate', () => {
  it('formats the local calendar date', () => {
    expect(localDate(new Date(2028, 1, 29, 23, 30))).toBe('2028-02-29')
  })
})

describe('nextPath', () => {
  it('returns a relative next path', () => {
    expect(nextPath('?next=%2Fjoin%2Fabc')).toBe('/join/abc')
  })

  it('defaults to the home page without a next param', () => {
    expect(nextPath('')).toBe('/')
  })

  it('rejects an absolute URL', () => {
    expect(nextPath('?next=https%3A%2F%2Fevil.example')).toBe('/')
  })

  it('rejects a protocol-relative URL', () => {
    expect(nextPath('?next=%2F%2Fevil.example')).toBe('/')
  })

  it('rejects a backslash host trick', () => {
    expect(nextPath('?next=%2F%5Cevil.example')).toBe('/')
  })
})
