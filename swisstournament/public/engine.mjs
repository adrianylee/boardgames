// Search for an entire matching. Points, projected opponent strength and a
// random tiebreak are compared in order, without trading points for tiebreaks.
const better = (a, b) => a.some((v, i) => v < b[i] && a.slice(0, i).every((x, j) => x === b[j]))
const add = (a, b) => a.map((v, i) => v + b[i])
const zero = [0, 0, 0, 0]

function bestMatching(available, costs) {
  const n = available.length
  const memo = new Map()
  let steps = 0
  function search(mask) {
    if (!mask) return { score: zero, games: [] }
    if (memo.has(mask)) return memo.get(mask)
    if (n > 18 && ++steps > 12000) return null
    const a = 31 - Math.clz32(mask & -mask)
    const rest = mask & ~(1 << a)
    let best = null
    for (const b of available[a]) {
      if (!(rest & (1 << b))) continue
      const child = search(rest & ~(1 << b))
      if (!child) continue
      const score = add(costs[a][b], child.score)
      if (!best || better(score, best.score)) best = { score, games: [[a,b], ...child.games] }
    }
    memo.set(mask, best)
    return best
  }
  return search(0xffffffff >>> (32 - n))?.games
}

function circle(first) {
  const ring = [...first.map(g => g[0]), ...first.map(g => g[1]).reverse()]
  return Array.from({length: ring.length - 1}, () => {
    const games = first.map((_, i) => [ring[i], ring[ring.length - 1 - i]])
    ring.splice(1, 0, ring.pop())
    return games
  })
}

// Certify a continuation before committing to a Swiss pairing late in a
// long event. A deterministic work limit lets a reload recover the same proof.
function continuation(history, n, limit) {
  const used = Array.from({length:n}, () => Array(n).fill(false))
  for (const games of history) for (const [a,b] of games) used[a][b] = used[b][a] = true
  let budget = 9000
  const plan = []
  function fill(games, mask) {
    if (--budget < 0) return false
    if (!mask) {
      plan.push(games.slice())
      if (plan.length + history.length === limit || fill([], 0xffffffff >>> (32 - n))) return true
      plan.pop()
      return false
    }
    const a = 31 - Math.clz32(mask & -mask)
    const rest = mask & ~(1 << a)
    for (let b = a+1; b < n && budget > 0; b++) {
      if (!(rest & (1 << b)) || used[a][b]) continue
      games.push([a,b])
      used[a][b] = used[b][a] = true
      if (fill(games, rest & ~(1 << b))) return true
      games.pop()
      used[a][b] = used[b][a] = false
    }
    return false
  }
  if (history.length === limit) return []
  return fill([], 0xffffffff >>> (32 - n)) ? plan : null
}

const signature = games => games.map(([a,b]) => Math.min(a,b)*32 + Math.max(a,b)).sort((a,b) => a-b).join(',')

export function pair(ids, rounds, limit = ids.length - 1) {
  const n = ids.length
  if (n < 2 || n > 32 || n % 2 || new Set(ids).size !== n || !Number.isInteger(limit) || limit < 1 || limit >= n || rounds.length >= limit)
    throw new RangeError('Choose an even team count from 2 to 32 and fewer rounds than teams.')
  if (!rounds.length) return ids.filter((_,i) => i % 2 === 0).map((id,i) => [id,ids[2*i+1]])
  const index = new Map(ids.map((id,i) => [id,i]))
  const opponents = ids.map(() => new Set())
  const wins = ids.map(() => 0)
  const history = rounds.map(round => round.map(({a,b,winner}) => {
    const left = index.get(a), right = index.get(b)
    opponents[left].add(right)
    opponents[right].add(left)
    wins[index.get(winner)]++
    return [left,right]
  }))
  const strength = opponents.map(group => [...group].reduce((sum, team) => sum + wins[team], 0))
  // Among draws with equal total gap, favor two one-win gaps over a two-win gap.
  const costs = ids.map((_, a) => ids.map((_, b) => {
    const gap = Math.abs(wins[a] - wins[b])
    const projectedStrength = (strength[a] + wins[b]) ** 2 + (strength[b] + wins[a]) ** 2
    return [gap, gap ** 2, projectedStrength, Math.random()]
  }))
  const available = opponents.map((played,a) => ids.map((_,i) => i)
    .filter(b => b !== a && !played.has(b)).sort((x,y) => better(costs[a][x], costs[a][y]) ? -1 : 1))
  let games = bestMatching(available, costs)
  // Through n/2 rounds every remaining graph has minimum degree >= n/2
  // before pairing, hence a perfect matching (Dirac's theorem).
  if (limit > n/2 || n > 18) {
    let plan = circle(history[0])
    for (let r = 0; r < history.length; r++) {
      const key = signature(history[r])
      const slot = plan.findIndex(candidate => signature(candidate) === key)
      if (slot >= 0) plan.splice(slot,1)
      else plan = continuation(history.slice(0,r+1), n, limit)
    }
    const score = games => games.reduce((total,[a,b]) => add(total,costs[a][b]), zero)
    const fallback = plan.reduce((best, next) => better(score(next),score(best)) ? next : best)
    if (!games || !better(score(games),score(fallback)) ||
        !continuation([...history,games],n,limit)) games = fallback
  }
  return games.map(([a,b]) => [ids[a],ids[b]])
}
