export interface StorageStatus {
  isPersisted: boolean
  usedBytes: number
  quotaBytes: number
}

export async function requestPersistentStorage(): Promise<boolean> {
  if ('storage' in navigator) {
    try {
      return await navigator.storage.persist()
    } catch {
      return false
    }
  }
  return false
}

export async function getStorageEstimate(): Promise<StorageStatus> {
  if (!('storage' in navigator)) {
    return { isPersisted: false, usedBytes: 0, quotaBytes: 0 }
  }

  const { storage } = navigator
  const isPersisted =
    typeof storage.persisted === 'function' ? await storage.persisted() : false

  if (typeof storage.estimate !== 'function') {
    return { isPersisted, usedBytes: 0, quotaBytes: 0 }
  }

  const estimate = await storage.estimate()

  return {
    isPersisted,
    usedBytes: estimate.usage || 0,
    quotaBytes: estimate.quota || 0,
  }
}
