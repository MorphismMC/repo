import { ref } from 'vue'

import { defineStore } from 'pinia'

import { ApiError, api, setApiAuth } from '@/api'
import type { AccessToken, Credentials, IssuedToken, TokenPermission } from '@/api/types'
import { i18n } from '@/i18n'
import { readStorage, writeStorage } from '@/lib/storage'
import { useToastStore } from './toast'

const STORAGE_KEY = 'haven:credentials'

function parseCredentials(raw: string | null): Credentials | null {
  if (!raw) return null
  try {
    const c: unknown = JSON.parse(raw)
    if (c && typeof c === 'object' && 'name' in c && 'secret' in c) {
      const { name, secret } = c
      if (typeof name === 'string' && typeof secret === 'string') return { name, secret }
    }
  } catch {
    /* corrupted storage — treated as signed out */
  }
  return null
}

/** "Keep me signed in" lives in localStorage; otherwise the tab's sessionStorage. */
function readStored(): { creds: Credentials; remember: boolean } | null {
  const local = parseCredentials(readStorage(STORAGE_KEY, 'local'))
  if (local) return { creds: local, remember: true }
  const session = parseCredentials(readStorage(STORAGE_KEY, 'session'))
  return session ? { creds: session, remember: false } : null
}

export const useAuthStore = defineStore('auth', () => {
  const credentials = ref<Credentials | null>(null)
  const me = ref<AccessToken | null>(null)
  const ready = ref(false)
  const signInOpen = ref(false)
  let remember = false

  function setSession(creds: Credentials | null, keep = remember): void {
    credentials.value = creds
    remember = keep
    setApiAuth(creds)
    writeStorage(STORAGE_KEY, null, 'local')
    writeStorage(STORAGE_KEY, null, 'session')
    if (creds) writeStorage(STORAGE_KEY, JSON.stringify(creds), keep ? 'local' : 'session')
  }

  function clearSession(): void {
    setSession(null)
    me.value = null
  }

  async function restore(): Promise<void> {
    const stored = readStored()
    if (stored) {
      setSession(stored.creds, stored.remember)
      try {
        me.value = await api.me()
      } catch (error) {
        // Only a definitive 401 clears the session; network failures keep it
        // so a flaky connection doesn't sign the user out.
        if (error instanceof ApiError && error.status === 401) clearSession()
      }
    }
    ready.value = true
  }

  void restore()

  function can(permission: TokenPermission): boolean {
    return me.value?.permissions.includes(permission) ?? false
  }

  /** Throws ApiError on failure — the dialog maps status to copy. */
  async function signIn(name: string, secret: string, keep: boolean): Promise<void> {
    const creds = { name, secret }
    me.value = await api.me(creds)
    setSession(creds, keep)
  }

  function signOut(): void {
    clearSession()
    useToastStore().toast(i18n.global.t('header.signedOut'))
  }

  /** After a secret rotation: keep the session working when it was our own token. */
  function adoptRotation(token: IssuedToken): void {
    if (!credentials.value || me.value?.id !== token.id) return
    const { secret, ...rest } = token
    me.value = rest
    setSession({ name: credentials.value.name, secret })
  }

  return { credentials, me, ready, signInOpen, can, signIn, signOut, adoptRotation }
})
