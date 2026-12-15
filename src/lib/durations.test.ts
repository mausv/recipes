import { describe, expect, it } from 'vitest'
import { splitDurations } from './durations'

function durations(text: string) {
  return splitDurations(text)
    .filter((s) => s.seconds !== null)
    .map((s) => [s.text, s.seconds])
}

describe('splitDurations', () => {
  it('splits text around a duration', () => {
    expect(splitDurations('Simmer for 20 minutes, stirring.')).toEqual([
      { text: 'Simmer for ', seconds: null },
      { text: '20 minutes', seconds: 1200 },
      { text: ', stirring.', seconds: null },
    ])
  })

  it('returns the whole text as one plain segment when there is no duration', () => {
    expect(splitDurations('Whisk the eggs.')).toEqual([{ text: 'Whisk the eggs.', seconds: null }])
  })

  it('returns no segments for empty text', () => {
    expect(splitDurations('')).toEqual([])
  })

  it('keeps a duration at the very start or end without empty segments', () => {
    expect(splitDurations('10 min')).toEqual([{ text: '10 min', seconds: 600 }])
    expect(splitDurations('Rest 5 minutes')).toEqual([
      { text: 'Rest ', seconds: null },
      { text: '5 minutes', seconds: 300 },
    ])
  })

  it('finds several durations in one step', () => {
    expect(durations('Bake 25 minutes, then rest 10 minutes.')).toEqual([
      ['25 minutes', 1500],
      ['10 minutes', 600],
    ])
  })

  it('rebuilds the original text from the segments', () => {
    const text = 'Boil 1 hour and 30 minutes at 180 °C, then cool for half an hour.'
    expect(
      splitDurations(text)
        .map((s) => s.text)
        .join('')
    ).toBe(text)
  })

  describe('in English', () => {
    it.each([
      ['20 minutes', 1200],
      ['1 minute', 60],
      ['20 min', 1200],
      ['20 mins', 1200],
      ['20min', 1200],
      ['20 min.', 1200],
      ['a 20-minute rest', 1200],
      ['1 hour', 3600],
      ['2 hours', 7200],
      ['2 hrs', 7200],
      ['3 h', 10800],
      ['45 seconds', 45],
      ['30 sec', 30],
      ['30 s', 30],
      ['1.5 hours', 5400],
      ['1½ hours', 5400],
      ['1 ½ hours', 5400],
      ['1 1/2 hours', 5400],
      ['1/2 hour', 1800],
      ['¼ hour', 900],
      ['2 and a half hours', 9000],
      ['an hour', 3600],
      ['a minute', 60],
      ['half an hour', 1800],
      ['half hour', 1800],
      ['an hour and a half', 5400],
      ['1 hour and a half', 5400],
      ['Bake 20 MINUTES', 1200],
    ])('reads %j', (text, seconds) => {
      expect(durations(text).map(([, s]) => s)).toEqual([seconds])
    })

    it.each([
      ['1 h 30 min', 5400],
      ['1 hour 30 minutes', 5400],
      ['1 hour and 30 minutes', 5400],
      ['1 hour, 30 minutes', 5400],
      ['2 minutes 30 seconds', 150],
      ['1 hr 5 min 10 sec', 3910],
    ])('reads the compound %j as one duration', (text, seconds) => {
      expect(durations(text)).toEqual([[text, seconds]])
    })

    it.each([
      ['10-12 minutes', 600],
      ['10 - 12 minutes', 600],
      ['10–12 minutes', 600],
      ['10 to 12 minutes', 600],
      ['2 or 3 hours', 7200],
    ])('uses the first number of the range %j', (text, seconds) => {
      expect(durations(text)).toEqual([[text, seconds]])
    })
  })

  describe('in Spanish', () => {
    it.each([
      ['20 minutos', 1200],
      ['1 minuto', 60],
      ['20 min', 1200],
      ['1 hora', 3600],
      ['2 horas', 7200],
      ['45 segundos', 45],
      ['30 seg', 30],
      ['1,5 horas', 5400],
      ['1½ horas', 5400],
      ['una hora', 3600],
      ['un minuto', 60],
      ['media hora', 1800],
      ['hora y media', 5400],
      ['una hora y media', 5400],
      ['1 hora y media', 5400],
      ['Hornea 20 MINUTOS', 1200],
    ])('reads %j', (text, seconds) => {
      expect(durations(text).map(([, s]) => s)).toEqual([seconds])
    })

    it.each([
      ['1 hora y 30 minutos', 5400],
      ['1 h 30 min', 5400],
      ['2 minutos y 30 segundos', 150],
    ])('reads the compound %j as one duration', (text, seconds) => {
      expect(durations(text)).toEqual([[text, seconds]])
    })

    it.each([
      ['10-12 minutos', 600],
      ['10 a 12 minutos', 600],
      ['2 o 3 horas', 7200],
    ])('uses the first number of the range %j', (text, seconds) => {
      expect(durations(text)).toEqual([[text, seconds]])
    })
  })

  describe('ignores numbers that are not durations', () => {
    it.each([
      'Preheat the oven to 180 °C.',
      'Preheat to 180°C.',
      'Heat to 350 degrees.',
      'Bake at 350 °F.',
      'Add 2 cups of flour.',
      'Add 3 eggs.',
      'Repeat step 3.',
      'Cook in 2 batches.',
      'Cut into 4 slices.',
      'Use 3 hens.',
      'Wait a few minutes.',
      'Add a second egg.',
      'Añade un segundo huevo.',
      'Calienta el horno a 180 °C.',
      'Agrega 2 tazas de harina.',
      'Repite el paso 3.',
      'Cook for 0 minutes.',
    ])('in %j', (text) => {
      expect(durations(text)).toEqual([])
    })
  })

  it('finds the duration next to a temperature', () => {
    expect(durations('Bake at 180 °C for 25 minutes.')).toEqual([['25 minutes', 1500]])
    expect(durations('Hornea a 180 °C durante 25 minutos.')).toEqual([['25 minutos', 1500]])
  })

  it('does not start a duration in the middle of a word or number', () => {
    expect(durations('Use model B2 hours ago')).toEqual([])
  })

  describe('long whitespace runs', () => {
    const spaces = ' '.repeat(64_000)

    it.each([
      ['after an hour', `1 hour${spaces}x`, 1],
      ['after a minute', `5 min${spaces}x`, 1],
      ['around a comma', `1 hour${spaces},${spaces}x`, 1],
      ['after "and"', `1 hour and${spaces}x`, 1],
      ['after a number', `1${spaces}x`, 0],
      ['after "half"', `half${spaces}x`, 0],
    ])('splits text with spaces %s quickly', (_label, text, found) => {
      const start = performance.now()
      expect(durations(text)).toHaveLength(found)
      expect(performance.now() - start).toBeLessThan(1000)
    })
  })
})
