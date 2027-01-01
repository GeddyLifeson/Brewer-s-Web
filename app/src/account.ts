import type { AuthError, SupabaseClient, User } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { program } from './program'
import { gone, mine, onSaved, take, tellGone } from './store'

// Accounts are optional. The account library is only fetched by somebody who uses one,
// so everybody else's app stays small and never talks to the account server.
const URL_ = 'https://zqzyssbihzczowbgdubu.supabase.co'
/** Made to be public: what it can reach is limited to a person's own rows by the database. */
const KEY = 'sb_publishable_555vqlGRjH--2wjYVj3zjw__iUqFySY'
/** Email sign-up opens once the site can send email to everybody. */
const MAIL = localStorage.getItem('mail') === 'yes'

type State = { user: User | null; ways: string[]; busy: boolean; at: number; wrong: string; fresh: boolean; turn: number }
export const account: State = { user: null, ways: MAIL ? ['email'] : [], busy: false, at: Number(localStorage.getItem('synced')) || 0, wrong: '', fresh: false, turn: 0 }
const watching = new Set<() => void>()
const tell = () => (account.turn++, watching.forEach(f => f()))
export const useAccount = () => (useSyncExternalStore(f => (watching.add(f), () => void watching.delete(f)), () => account.turn), account)

let client: Promise<SupabaseClient> | null = null
function connect() {
  return (client ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const c = createClient(URL_, KEY, { auth: { flowType: 'pkce', storageKey: 'account', detectSessionInUrl: false } })
    c.auth.onAuthStateChange((what, session) => {
      const before = account.user?.id
      account.user = session?.user ?? null
      if (what === 'SIGNED_OUT') account.at = 0
      tell()
      // Not inside this callback: the library must finish its own work first.
      if (account.user && account.user.id !== before) setTimeout(() => void sync())
    })
    return c
  }))
}

/** Which ways to sign in are switched on. Without an answer, none are offered. */
export async function findWays() {
  try {
    const r = await fetch(URL_ + '/auth/v1/settings', { headers: { apikey: KEY } })
    const { external } = (await r.json()) as { external: Record<string, boolean> }
    account.ways = [...['google', 'discord'].filter(w => external[w]), ...(MAIL ? ['email'] : [])]
    tell()
  } catch { /* no internet */ }
}

async function finish(query: string) {
  const q = new URLSearchParams(query)
  const code = q.get('code')
  if (!code) return q.get('error') ? 'Signing in was stopped, so nothing changed.' : ''
  const { error } = await (await connect()).auth.exchangeCodeForSession(code)
  return error ? 'That sign-in link only works once, in the browser where you asked for it. Please sign in again.' : ''
}

/** Called once the decks are read. Gives back something to tell the person, if anything. */
export async function wake(say: (text: string) => void) {
  const back = async (query: string) => {
    const wrong = await finish(query)
    say(wrong || 'You are signed in')
  }
  program?.onSignedIn(q => void back(q))
  const query = (await program?.waiting()) ?? (/[?&](code|error)=/.test(location.search) ? location.search : '')
  if (query && !program) history.replaceState(null, '', location.pathname + location.hash)
  if (query) void back(query)
  else if (localStorage.getItem('account')) void connect()
  void findWays()
  onSaved.current = soon
  addEventListener('online', () => void sync())
  addEventListener('visibilitychange', () => void (document.hidden ? timer && sync() : sync()))
}

// ---- signing in and out ----
const WORDS: Record<string, string> = {
  invalid_credentials: 'That email and password do not match.',
  email_not_confirmed: 'This email is not confirmed yet. Enter the code we sent, or ask for a new one.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email.',
  weak_password: 'That password is too easy to guess. Use at least 8 characters, and not a common one.',
  same_password: 'That is already your password.',
  otp_expired: 'That code is wrong or too old. Check it, or ask for a new one.',
  over_email_send_rate_limit: 'Too many emails were asked for. Wait a minute, then try again.',
  over_request_rate_limit: 'Too many tries. Wait a minute, then try again.',
  email_address_invalid: 'That email address does not look right.',
  email_address_not_authorized: 'The site cannot send email to this address yet.',
  signup_disabled: 'New accounts are closed for now.',
}
const check = (e: AuthError | null) => {
  if (e) throw Error(WORDS[e.code ?? ''] ?? (e.status ? 'That did not work. Please try again.' : 'The account server could not be reached. Your decks are safe on this device.'))
}
const auth = async () => (await connect()).auth
const here = () => (program ? 'lotusweft://signed-in' : new URL('./', location.href).href.split('#')[0])

export async function signUp(email: string, password: string) {
  const { data, error } = await (await auth()).signUp({ email, password, options: { emailRedirectTo: here() } })
  check(error)
  return !data.session
}
export const signIn = async (email: string, password: string) => {
  const { error } = await (await auth()).signInWithPassword({ email, password })
  if (error?.code === 'email_not_confirmed') return false
  check(error)
  return true
}
export async function signInWith(provider: 'google' | 'discord') {
  const { data, error } = await (await auth()).signInWithOAuth({ provider, options: { redirectTo: here(), skipBrowserRedirect: true } })
  check(error)
  program ? program.outside(data.url!) : location.assign(data.url!)
}
export const forgot = async (email: string) => check((await (await auth()).resetPasswordForEmail(email, { redirectTo: here() })).error)
export type Why = 'signup' | 'recovery' | 'email_change'
export const enterCode = async (email: string, token: string, type: Why) => check((await (await auth()).verifyOtp({ email, token, type })).error)
export const again = async (email: string, type: Why) => (type === 'recovery' ? forgot(email) : check((await (await auth()).resend({ email, type, options: { emailRedirectTo: here() } })).error))
export const setPassword = async (password: string) => check((await (await auth()).updateUser({ password })).error)
export const setEmail = async (email: string) => check((await (await auth()).updateUser({ email }, { emailRedirectTo: here() })).error)
export async function signOut(everywhere = false) {
  check((await (await auth()).signOut({ scope: everywhere ? 'global' : 'local' })).error)
  localStorage.removeItem('synced')
}
export async function deleteAccount() {
  const c = await connect()
  const { error } = await c.rpc('delete_my_account')
  if (error) throw Error('The account could not be deleted. Check your internet and try again.')
  await c.auth.signOut({ scope: 'local' }).catch(() => {})
  localStorage.removeItem('synced')
  localStorage.removeItem('account')
  account.user = null
  tell()
}

// ---- keeping decks the same everywhere ----
type Row = { key: string; changed: number; body: unknown }
let timer = 0
let running: Promise<boolean> | null = null
let more = false
function soon() {
  if (!account.user) return
  clearTimeout(timer)
  timer = setTimeout(() => void sync(), 3000) as unknown as number
}
/** Sends what is newer here and fetches what is newer there. The newest change of each deck wins. */
export function sync(): Promise<boolean> {
  clearTimeout(timer)
  timer = 0
  if (!account.user || !client) return Promise.resolve(false)
  if (running) {
    more = true
    return running
  }
  account.busy = true
  tell()
  return (running = once(account.user.id).then(
    () => ((account.at = Date.now()), localStorage.setItem('synced', String(account.at)), (account.wrong = ''), true),
    (e: Error) => ((account.wrong = e.message === 'account_full' ? 'This account is full. Delete some old decks or versions to save new ones.' : navigator.onLine ? 'The last save to your account did not work. It tries again by itself.' : 'Offline. Your decks are safe here and go to your account when you are back.'), false),
  ).finally(() => {
    running = null
    account.busy = false
    tell()
    if (more) {
      more = false
      soon()
    }
  }))
}

async function once(user: string) {
  const c = await connect()
  const far = new Map<string, { changed: number; gone: boolean }>()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await c.from('saves').select('key, changed').order('key').range(from, from + 999)
    if (error) throw Error(error.message)
    data.forEach(r => far.set(r.key, { changed: r.changed, gone: false }))
    if (data.length < 1000) break
  }
  const { data: removed, error } = await c.from('saves').select('key').is('body', null).limit(3000)
  if (error) throw Error(error.message)
  removed.forEach(r => far.has(r.key) && (far.get(r.key)!.gone = true))

  const near = await mine()
  const dropped = await gone()
  const up: Row[] = []
  const down: string[] = []
  for (const [key, row] of near) {
    const f = far.get(key)
    if (!f || row.changed > f.changed) up.push({ key, ...row })
    else if (f.changed > row.changed) f.gone ? await take(key, null, f.changed) : down.push(key)
  }
  for (const [key, f] of far) {
    if (near.has(key) || f.gone) continue
    dropped[key] >= f.changed ? up.push({ key, changed: dropped[key], body: null }) : down.push(key)
  }
  // Decks before their versions, a few at a time.
  down.sort()
  for (let i = 0; i < down.length; i += 20) {
    const { data, error } = await c.from('saves').select('key, changed, body').in('key', down.slice(i, i + 20))
    if (error) throw Error(error.message)
    for (const r of (data as Row[]).sort((a, b) => (a.key < b.key ? -1 : 1))) if (account.user?.id === user) await take(r.key, r.body, r.changed)
  }
  for (let i = 0; i < up.length; i += 20) {
    if (account.user?.id !== user) return
    const { error } = await c.from('saves').upsert(up.slice(i, i + 20).map(r => ({ ...r, user_id: user })), { onConflict: 'user_id,key' })
    if (error) throw Error(error.message)
  }
  await tellGone(Object.keys(dropped))
}
