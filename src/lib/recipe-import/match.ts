function words(name: string) {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

function sameWord(a: string, b: string) {
  return a === b || a + 's' === b || b + 's' === a || a + 'es' === b || b + 'es' === a
}

function containsAll(haystack: string[], needles: string[]) {
  return needles.every((needle) => haystack.some((word) => sameWord(word, needle)))
}

function score(line: string[], candidate: string[]) {
  const lineCoversCandidate = containsAll(line, candidate)
  const candidateCoversLine = containsAll(candidate, line)
  if (lineCoversCandidate && candidateCoversLine) return 1000
  if (lineCoversCandidate) return 500 + candidate.length * 10 - line.length
  if (candidateCoversLine) return 100 - candidate.length
  return 0
}

export function matchIngredient<T extends { name: string }>(name: string, library: T[]) {
  const line = words(name)
  if (line.length === 0) return null
  let best: T | null = null
  let bestScore = 0
  for (const item of library) {
    const candidate = words(item.name)
    const itemScore = candidate.length ? score(line, candidate) : 0
    if (itemScore > bestScore) {
      best = item
      bestScore = itemScore
    }
  }
  return best
}
