import { describe, expect, it, vi } from 'vitest'

import { calculateImageDimensions, reduceProductImage, type ImageProcessingPlatform } from './product-image'

describe('product image processing (RF-INV-09)', () => {
  it('fits the longest side to 320 pixels without changing proportions or enlarging', () => {
    expect(calculateImageDimensions(1600, 900)).toEqual({ width: 320, height: 180 })
    expect(calculateImageDimensions(900, 1600)).toEqual({ width: 180, height: 320 })
    expect(calculateImageDimensions(200, 120)).toEqual({ width: 200, height: 120 })
  })

  it('rejects a non-image file and an image over 10 MB with Spanish messages', async () => {
    const platform = createPlatform()
    const textFile = new File(['text'], 'nota.txt', { type: 'text/plain' })
    const oversizedImage = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'grande.jpg', { type: 'image/jpeg' })

    const textResult = await reduceProductImage(textFile, platform)
    const sizeResult = await reduceProductImage(oversizedImage, platform)

    expect(textResult).toMatchObject({ ok: false, error: { why: expect.stringContaining('no es una imagen') } })
    expect(sizeResult).toMatchObject({ ok: false, error: { why: expect.stringContaining('10 MB') } })
    expect(platform.decode).not.toHaveBeenCalled()
  })

  it('decodes with EXIF orientation, encodes JPEG and steps quality down to 60 KB', async () => {
    const qualities: number[] = []
    const platform = createPlatform({
      encodeJpeg: vi.fn(async (_bitmap, dimensions, quality) => {
        qualities.push(quality)
        expect(dimensions).toEqual({ width: 320, height: 180 })
        return new Blob(['x'.repeat(quality > 0.7 ? 70 * 1024 : 55 * 1024)], { type: 'image/jpeg' })
      }),
    })
    const file = new File(['source'], 'botella.png', { type: 'image/png' })

    const result = await reduceProductImage(file, platform)

    expect(result).toEqual({ ok: true, value: { mimeType: 'image/jpeg', dataBase64: 'QUJD' } })
    expect(platform.decode).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' })
    expect(qualities).toEqual([0.8, 0.7])
    expect(platform.closeBitmap).toHaveBeenCalledOnce()
  })

  it('returns a clear error if the JPEG remains above 60 KB at minimum quality', async () => {
    const platform = createPlatform({
      encodeJpeg: vi.fn(async () => new Blob(['x'.repeat(61 * 1024)], { type: 'image/jpeg' })),
    })
    const result = await reduceProductImage(new File(['source'], 'botella.jpg', { type: 'image/jpeg' }), platform)

    expect(result).toMatchObject({ ok: false, error: { why: expect.stringContaining('60 KB') } })
  })
})

function createPlatform(overrides: Partial<ImageProcessingPlatform> = {}): ImageProcessingPlatform {
  return {
    decode: vi.fn(async () => ({ width: 1600, height: 900, close: vi.fn() })),
    encodeJpeg: vi.fn(async () => new Blob(['image'], { type: 'image/jpeg' })),
    toBase64: vi.fn(async () => 'QUJD'),
    closeBitmap: vi.fn(),
    ...overrides,
  }
}
