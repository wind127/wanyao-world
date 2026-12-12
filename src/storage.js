import { pack, restore, start } from './session.js'

const SLOT = 'lujiang.v1.volumes'

// One write for both volumes. A failed write leaves the last good pair intact.
// The caller can still export either volume without access to browser storage.
export function openShelf(storage) {
  let original, last, previous = null, conflict = false
  const shelf = { issue: '', damaged: '', load, save, swap, prior: () => previous }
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
      last = data.current
      return restore(last)
    } catch {
      shelf.damaged = original
      conflict = true
      shelf.issue = '旧档读取失败，已保护原文件。当前进度仅在本页有效，请导出后再关闭。'
      return start()
    }
  }
  function save(session) {
    last = pack(session)
    if (conflict || original === undefined) return false
    try {
      if (storage.getItem(SLOT) !== original) {
        conflict = true
        shelf.issue = '另一窗口已改变存档。本页已停止自动保存，请先导出进度。'
        return false
      }
      const next = JSON.stringify({current:last, previous})
      storage.setItem(SLOT, next)
      original = next
      shelf.issue = ''
      return true
    } catch {
      shelf.issue = '本次自动保存失败，进度仍在本页，请导出后再关闭。'
      return false
    }
  }
  function swap(current, next) {
    previous = pack(current)
    return save(next)
  }
  return shelf
}
