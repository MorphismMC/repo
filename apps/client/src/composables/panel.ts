import { computed, ref, watch, type Ref } from 'vue'

import { storeToRefs } from 'pinia'

import { ApiError } from '@/api'
import { i18n } from '@/i18n'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'

const isForbidden = (e: unknown) => e instanceof ApiError && e.status === 403

/**
 * Admin-panel data: (re)loads whenever the signed-in token changes and maps a
 * 403 to the shared no-permission copy, anything else to `errorKey`.
 */
export function usePanelData<T>(fetcher: () => Promise<T>, initial: T, errorKey: string) {
  const data = ref(initial) as Ref<T>
  const loading = ref(true)
  const failure = ref<string | null>(null)
  const { me } = storeToRefs(useAuthStore())

  async function load(): Promise<void> {
    loading.value = true
    failure.value = null
    try {
      data.value = await fetcher()
    } catch (error) {
      failure.value = isForbidden(error) ? 'common.noPermission' : errorKey
    } finally {
      loading.value = false
    }
  }

  watch(() => me.value?.id, load, { immediate: true })

  const error = computed(() => (failure.value ? i18n.global.t(failure.value) : ''))
  return { data, loading, error, load }
}

/** Mutation runner for panel actions: tracks `pending` and toasts failures. */
export function useAction() {
  const pending = ref(false)
  const { toast } = useToastStore()

  async function run(task: () => Promise<unknown>): Promise<void> {
    pending.value = true
    try {
      await task()
    } catch (error) {
      toast(
        i18n.global.t(isForbidden(error) ? 'common.noPermission' : 'common.somethingWrong'),
        'error',
      )
    } finally {
      pending.value = false
    }
  }

  return { pending, run }
}
