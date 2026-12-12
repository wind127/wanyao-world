// Keep only primitive totals. Old months never see later changes to a
// person's class or a house's power, and the archive stays small at year 100.
export const tiers = ['雇工', '小户', '东家', '大户']

export function capture(w) {
  const wealth = tiers.map(() => 0)
  let cash = 0, savings = 0
  for (const p of w.people) {
    const rank = tiers.indexOf(p.social)
    if (rank !== -1) wealth[rank]++
    cash += p.coins
    savings += p.invested ?? 0
  }
  return {
    day: w.day, power: w.factions.map(f => f.power), wealth, cash,
    // Claims cancel against debts inside the same population.
    net: cash + savings + (w.market?.assets ?? []).reduce((sum, a) => sum + a.price, 0),
    food: w.places.reduce((sum, loc) => sum + loc.food, 0)
  }
}
