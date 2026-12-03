// Короткая длительность: «45 сек», «12 мин», «3 ч», «2 дн».
export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) ms = 0
  const s = Math.floor(ms / 1000)
  if (s < 60) return s + ' сек'
  const m = Math.floor(s / 60)
  if (m < 60) return m + ' мин'
  const h = Math.floor(m / 60)
  if (h < 24) return h + ' ч'
  return Math.floor(h / 24) + ' дн'
}
