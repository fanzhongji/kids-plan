// 生成 PNG 图标（橙底白勾），不依赖第三方库。用法：node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

// 点到线段的距离，用来画对勾
function distToSeg(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

function icon(size, rounded) {
  const bg = [0xff, 0xb7, 0x03]
  const s = size / 100
  const P = [[27 * s, 52 * s], [43 * s, 68 * s], [74 * s, 34 * s]]
  const half = 6 * s
  const r = rounded ? 22 * s : 0
  const raw = Buffer.alloc(size * (size * 4 + 1))
  let o = 0
  for (let y = 0; y < size; y++) {
    raw[o++] = 0
    for (let x = 0; x < size; x++) {
      const cx = x + 0.5, cy = y + 0.5
      // 圆角外透明
      const qx = Math.max(r - cx, 0, cx - (size - r)), qy = Math.max(r - cy, 0, cy - (size - r))
      const inside = r === 0 || Math.hypot(qx, qy) <= r
      const d = Math.min(distToSeg(cx, cy, P[0], P[1]), distToSeg(cx, cy, P[1], P[2]))
      const a = Math.max(0, Math.min(1, half - d + 0.5)) // 简单抗锯齿
      const col = bg.map((c) => Math.round(c * (1 - a) + 255 * a))
      raw[o++] = col[0]; raw[o++] = col[1]; raw[o++] = col[2]; raw[o++] = inside ? 255 : 0
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const out = new URL('../public/', import.meta.url)
writeFileSync(new URL('icon-192.png', out), icon(192, true))
writeFileSync(new URL('icon-512.png', out), icon(512, true))
// iOS 会自己裁圆角，主屏幕图标用满底方图
writeFileSync(new URL('apple-touch-icon.png', out), icon(180, false))
console.log('icons written')
