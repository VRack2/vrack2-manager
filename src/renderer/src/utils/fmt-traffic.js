import { fmtMB } from './fmt-mb.js'

// MB-трафик: крупные значения в MB (fmtMB), мелкие — в KB.
export function fmtTraffic(v) {
  if (v >= 1) return fmtMB(v)
  return Math.round(v * 1024) + 'KB'
}
