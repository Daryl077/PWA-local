import type { AppError, Result } from '../../../contracts/common'
import { z } from 'zod'

const MAX_IMAGE_SIDE = 320
const MAX_SOURCE_BYTES = 10 * 1024 * 1024
const MAX_JPEG_BYTES = 60 * 1024
const JPEG_QUALITIES = [0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1] as const
const MAX_BASE64_LENGTH = Math.ceil(MAX_JPEG_BYTES / 3) * 4

export const productImageDataSchema = z.string()
  .min(4)
  .max(MAX_BASE64_LENGTH, 'La imagen JPEG no puede superar los 60 KB.')
  .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/, 'La imagen debe estar codificada en base64.')

export type ImageDimensions = { width: number; height: number }
export type ProcessedProductImage = { mimeType: 'image/jpeg'; dataBase64: string }
export type DecodedProductImage = { width: number; height: number; close(): void }

/** Adaptador pequeño para que las pruebas no dependan del canvas de jsdom. */
export type ImageProcessingPlatform = {
  decode(file: File, options: ImageBitmapOptions): Promise<DecodedProductImage>
  encodeJpeg(image: DecodedProductImage, dimensions: ImageDimensions, quality: number): Promise<Blob>
  toBase64(blob: Blob): Promise<string>
  closeBitmap(image: DecodedProductImage): void
}

export function calculateImageDimensions(width: number, height: number): ImageDimensions {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new RangeError('Las dimensiones de la imagen deben ser mayores que cero.')
  }
  const longestSide = Math.max(width, height)
  if (longestSide <= MAX_IMAGE_SIDE) return { width, height }

  const scale = MAX_IMAGE_SIDE / longestSide
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

export async function reduceProductImage(
  file: File,
  platform: ImageProcessingPlatform = browserImageProcessingPlatform,
): Promise<Result<ProcessedProductImage>> {
  const validationError = validateImageFile(file)
  if (validationError) return { ok: false, error: validationError }

  let image: DecodedProductImage
  try {
    image = await platform.decode(file, { imageOrientation: 'from-image' })
  } catch {
    return { ok: false, error: invalidImageContentError() }
  }

  try {
    const dimensions = calculateImageDimensions(image.width, image.height)
    for (const quality of JPEG_QUALITIES) {
      const jpeg = await platform.encodeJpeg(image, dimensions, quality)
      if (jpeg.type !== 'image/jpeg') return { ok: false, error: jpegEncodingError() }
      if (jpeg.size <= MAX_JPEG_BYTES) {
        const encoded = await platform.toBase64(jpeg)
        return { ok: true, value: { mimeType: 'image/jpeg', dataBase64: base64Payload(encoded) } }
      }
    }
    return { ok: false, error: imageTooLargeError() }
  } catch {
    return { ok: false, error: imageProcessingError() }
  } finally {
    platform.closeBitmap(image)
  }
}

function validateImageFile(file: File): AppError | null {
  if (!file.type.toLowerCase().startsWith('image/')) return invalidImageTypeError()
  if (file.size > MAX_SOURCE_BYTES) return sourceImageTooLargeError()
  if (file.size === 0) return emptyImageError()
  return null
}

function base64Payload(value: string): string {
  const commaIndex = value.lastIndexOf(',')
  return value.startsWith('data:') && commaIndex >= 0 ? value.slice(commaIndex + 1) : value
}

const browserImageProcessingPlatform: ImageProcessingPlatform = {
  async decode(file, options) {
    return await globalThis.createImageBitmap(file, options)
  },
  async encodeJpeg(image, dimensions, quality) {
    const canvas = document.createElement('canvas')
    canvas.width = dimensions.width
    canvas.height = dimensions.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No se pudo preparar el lienzo de imagen.')
    context.drawImage(image as CanvasImageSource, 0, 0, dimensions.width, dimensions.height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('El navegador no pudo generar el JPEG.'))
      }, 'image/jpeg', quality)
    })
  },
  async toBase64(blob) {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('El navegador no pudo leer la imagen comprimida.'))
          return
        }
        resolve(base64Payload(reader.result))
      }
      reader.onerror = () => reject(new Error('El navegador no pudo leer la imagen comprimida.'))
      reader.readAsDataURL(blob)
    })
  },
  closeBitmap(image) {
    image.close()
  },
}

function invalidImageTypeError(): AppError {
  return {
    code: 'INVALID_IMAGE_TYPE',
    what: 'No se pudo procesar la imagen.',
    why: 'El archivo elegido no es una imagen.',
    how: 'Elige una foto en formato JPEG, PNG o HEIC.',
  }
}

function sourceImageTooLargeError(): AppError {
  return {
    code: 'IMAGE_FILE_TOO_LARGE',
    what: 'No se pudo procesar la imagen.',
    why: 'El archivo elegido supera los 10 MB.',
    how: 'Elige una foto más pequeña o reduce su tamaño antes de seleccionarla.',
  }
}

function emptyImageError(): AppError {
  return {
    code: 'EMPTY_IMAGE',
    what: 'No se pudo procesar la imagen.',
    why: 'El archivo elegido está vacío.',
    how: 'Elige otra foto e inténtalo de nuevo.',
  }
}

function invalidImageContentError(): AppError {
  return {
    code: 'INVALID_IMAGE_CONTENT',
    what: 'No se pudo abrir la imagen.',
    why: 'El navegador no reconoce el contenido del archivo elegido.',
    how: 'Elige otra foto en un formato de imagen compatible.',
  }
}

function imageTooLargeError(): AppError {
  return {
    code: 'IMAGE_OUTPUT_TOO_LARGE',
    what: 'No se pudo guardar la imagen.',
    why: 'La foto sigue superando los 60 KB después de reducirla.',
    how: 'Elige una foto con menos detalle o recórtala antes de seleccionarla.',
  }
}

function jpegEncodingError(): AppError {
  return {
    code: 'IMAGE_JPEG_FAILED',
    what: 'No se pudo guardar la imagen.',
    why: 'El navegador no generó un archivo JPEG.',
    how: 'Prueba con otra foto o con otro navegador.',
  }
}

function imageProcessingError(): AppError {
  return {
    code: 'IMAGE_PROCESSING_FAILED',
    what: 'No se pudo procesar la imagen.',
    why: 'El navegador no pudo reducir o leer la foto.',
    how: 'Elige otra imagen y vuelve a intentarlo.',
  }
}
