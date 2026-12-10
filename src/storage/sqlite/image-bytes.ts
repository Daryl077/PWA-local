export function decodeImageBase64(dataBase64: string): Uint8Array {
  const binary = atob(dataBase64)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

export function encodeImageBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}
