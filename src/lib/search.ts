export function ftsQuery(input: string) {
  const words = input.normalize('NFC').match(/[\p{L}\p{N}\p{M}]+/gu)
  return words ? words.map((word) => `"${word}"*`).join(' ') : null
}
