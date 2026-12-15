import { describe, expect, it } from 'vitest'
import { ftsQuery } from './search'

describe('ftsQuery', () => {
  it('turns a word into a quoted prefix term', () => {
    expect(ftsQuery('chick')).toBe('"chick"*')
  })

  it('requires every word by joining the terms with spaces', () => {
    expect(ftsQuery('lentil soup')).toBe('"lentil"* "soup"*')
  })

  it('returns null for empty input', () => {
    expect(ftsQuery('')).toBeNull()
  })

  it('returns null for whitespace-only input', () => {
    expect(ftsQuery('   \t ')).toBeNull()
  })

  it('returns null for punctuation-only input', () => {
    expect(ftsQuery('"*-()^:+')).toBeNull()
  })

  it('drops double quotes instead of passing them through', () => {
    expect(ftsQuery('"mom\'s" pie"')).toBe('"mom"* "s"* "pie"*')
  })

  it('drops stray asterisks and minus signs', () => {
    expect(ftsQuery('-soup* *rice')).toBe('"soup"* "rice"*')
  })

  it('drops parentheses, carets and plus signs', () => {
    expect(ftsQuery('(rice + beans)^')).toBe('"rice"* "beans"*')
  })

  it('quotes operator keywords so they match as words', () => {
    expect(ftsQuery('salt AND pepper OR NOT NEAR')).toBe(
      '"salt"* "AND"* "pepper"* "OR"* "NOT"* "NEAR"*'
    )
  })

  it('splits a column filter into plain words', () => {
    expect(ftsQuery('title:soup')).toBe('"title"* "soup"*')
  })

  it('keeps accented letters and ñ', () => {
    expect(ftsQuery('jalapeño limón')).toBe('"jalapeño"* "limón"*')
  })

  it('composes decomposed accents into a single word', () => {
    expect(ftsQuery('jalapeño')).toBe('"jalapeño"*')
  })

  it('keeps digits', () => {
    expect(ftsQuery('5-minute eggs')).toBe('"5"* "minute"* "eggs"*')
  })
})
