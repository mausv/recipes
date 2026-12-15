import type { Locale } from '.'

const intlLocales: Record<Locale, string> = { en: 'en-US', es: 'es-MX' }

const spanishUnits = new Map([
  ['tsp', 'cdta'],
  ['tbsp', 'cda'],
  ['cup', 'taza'],
  ['fl oz', 'oz fl'],
])

export function intlLocale(locale: Locale) {
  return intlLocales[locale]
}

export function dateFormatter(locale: Locale, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(intlLocales[locale], options)
}

export function formatRating(rating: number, locale: Locale) {
  return rating.toLocaleString(intlLocales[locale], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

export function formatCalendarDate(date: string, locale: Locale) {
  return new Intl.DateTimeFormat(intlLocales[locale], {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}

export function unitLabel(unit: string, locale: Locale) {
  return (locale === 'es' && spanishUnits.get(unit)) || unit
}
