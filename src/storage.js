import { pack, restore, start, LIMIT } from './session.js'
import { continueWorld, readClock, settle } from './continuity.js'

// Keep this edition separate from other games on the same Pages origin.
export const SLOT = 'lujiang.v1.homecoming'

// One write for both volumes. A failed write leaves the last good pair intact.
// The caller can still export either volume without access to browser storage.
export function openShelf(storage) {
  let original, previous = null, conflict = false
  let clock = readClock(), before = null, frozenAt = null
  const shelf = { issue: '', damaged: '', load, save, swap, prior: () => previous,
    get clock() { return clock }, check, toggle, depart, resume, departure, undo }
  function load() {
    try {
      original = storage.getItem(SLOT)
    } catch {
      shelf.issue = '浏览器未开放本地存储。请在关闭前导出存档。'
      return start()
    }
    if (original === null) return start()
    try {
      const data = JSON.parse(original)
      if (data.previous !== null && typeof data.previous !== 'string') throw new Error()
      previous = data.previous
      const game = restore(data.current)
      clock = readClock(data.clock, game)
      return game
    } catch {
      shelf.damaged = original
      conflict = true
      shelf.issue = '旧档读取失败，已保护原文件。当前进度仅在本页有效，请导出后再关闭。'
      return start()
    }
  }
  function check() {
    if (conflict || original === undefined) return false
    try {
      if (storage.getItem(SLOT) !== original) {
        conflict = true
        shelf.issue = '另一窗口已改变存档。本页已停止自动保存，请先导出进度。'
        return false
      }
      return true
    } catch {
      shelf.issue = '浏览器未开放本地存储。请在关闭前导出存档。'
      return false
    }
  }
  function save(session, pending) {
    // A deliberate local move after a failed write must not revive an expired
    // receipt, or count the time spent playing as another absence.
    if (!pending) {
      clock = readClock({ ...clock, since:null }, session)
      frozenAt = null
      if (!clock.receipt) before = null
      pending = clock
    }
    if (!check()) return false
    try {
      const state = readClock(pending, session)
      const next = JSON.stringify({current:pack(session), previous, clock:state})
      storage.setItem(SLOT, next)
      original = next
      clock = state
      frozenAt = null
      if (!clock.receipt) before = null
      shelf.issue = ''
      return true
    } catch {
      shelf.issue = '本次自动保存失败，进度仍在本页，请导出后再关闭。'
      return false
    }
  }
  function swap(current, next) {
    previous = pack(current)
    // Explicit consent applies only to the currently open volume.
    before = null
    clock = readClock()
    return save(next)
  }
  function toggle(game) {
    return save(game, { enabled:!clock.enabled, receipt:clock.receipt })
  }
  function depart(game, now) {
    // Both visibilitychange and pagehide may fire for a single departure.
    if (!clock.enabled || game.w.day >= LIMIT || !Number.isSafeInteger(now) || now < 0) return false
    if (clock.since !== null && frozenAt === null) return false
    // A failed return left the old departure on disk. Resume the timer from
    // the actual time away, never including time spent waiting in this tab.
    const pending = frozenAt === null ? 0 : Math.max(0, frozenAt - clock.since)
    clock = { ...clock, since:Math.max(0, now - pending) }
    frozenAt = null
    return save(game, clock)
  }
  function resume(game, now) {
    const pending = settle(clock, game.w.day, frozenAt ?? now)
    if (!pending) return null
    // Only a successful save consumes this interval. Keep the first arrival
    // in memory even if storage remains full across multiple retries.
    frozenAt ??= now
    if (!check()) return null
    const next = pending.days ? continueWorld(game, pending.days) : game
    if (!save(next, pending.clock) || !pending.days) return null
    before = game
    return next
  }
  function departure(game) {
    if (clock.receipt?.to !== game.w.day) return null
    // A receipt carries only dates. Rebuild its pre-trip state if reloaded.
    before ??= restore(pack(game), clock.receipt.from)
    return { ...before, role:game.role, stars:game.stars.slice() }
  }
  function undo(game) {
    const prior = departure(game)
    return prior && save(prior, { enabled:clock.enabled }) ? prior : null
  }
  return shelf
}
