import { mutate } from 'swr'
import { IS_DEMO } from '@/lib/config/env'
import { clone, demoDelay } from '@/lib/demo/db'

/**
 * Single switch between the Laravel API and the isolated demo adapter.
 * Every feature service goes through this function, so components never
 * know which data source is used.
 */
export async function run<T>(api: () => Promise<T>, demo: () => T, delay?: number): Promise<T> {
  if (!IS_DEMO) return api()
  await demoDelay(delay)
  return clone(demo())
}

/** Revalidate every SWR key whose first segment matches one of the given resources. */
export function revalidate(...resources: string[]) {
  return mutate((key) => Array.isArray(key) && resources.includes(key[0] as string))
}
