/** In-place radix-2 FFT. Both arrays must have the same power-of-two length. */
export function fft(re: Float32Array, im: Float32Array, inverse = false) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / size
    const stepRe = Math.cos(angle)
    const stepIm = Math.sin(angle)
    for (let start = 0; start < n; start += size) {
      let wRe = 1
      let wIm = 0
      for (let k = start; k < start + size / 2; k++) {
        const other = k + size / 2
        const tRe = re[other] * wRe - im[other] * wIm
        const tIm = re[other] * wIm + im[other] * wRe
        re[other] = re[k] - tRe
        im[other] = im[k] - tIm
        re[k] += tRe
        im[k] += tIm
        const next = wRe * stepRe - wIm * stepIm
        wIm = wRe * stepIm + wIm * stepRe
        wRe = next
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n
      im[i] /= n
    }
  }
}
