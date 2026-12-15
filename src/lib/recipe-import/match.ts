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

export function ingredientMatcher<T extends { name: string }>(library: T[]) {
  const candidates = library
    .map((item) => ({ item, words: words(item.name) }))
    .filter((candidate) => candidate.words.length > 0)

  return (name: string) => {
    const line = words(name)
    if (line.length === 0) return null
    let best: T | null = null
    let bestScore = 0
    for (const candidate of candidates) {
      const candidateScore = score(line, candidate.words)
      if (candidateScore > bestScore) {
        best = candidate.item
        bestScore = candidateScore
      }
    }
    return best
  }
}
