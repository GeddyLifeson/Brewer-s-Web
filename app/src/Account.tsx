import { useState, type FormEvent, type ReactNode } from 'react'
import { account, again, deleteAccount, enterCode, forgot, setEmail, setPassword, signIn, signInWith, signOut, signUp, sync, useAccount, type Why } from './account'
import { Sheet, toast } from './pieces'
import { emptyDevice, useStore } from './store'

type Page = 'new' | 'in' | 'forgot' | 'code' | 'password'
const TITLES: Record<Page, string> = { new: 'Create your account', in: 'Sign in', forgot: 'Forgot your password?', code: 'Check your email', password: 'Choose a new password' }

/** A form that sends once, says what went wrong, and can be used from the keyboard. */
function Form({ send, go, children }: { send: (f: FormData) => Promise<void>; go: string; children: ReactNode }) {
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState('')
  const on = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    setWrong('')
    await send(new FormData(e.currentTarget)).catch((x: Error) => setWrong(x.message))
    setBusy(false)
  }
  return (
    <form className="account" onSubmit={e => void on(e)}>
      {children}
      {wrong && <p className="warn" role="alert">{wrong}</p>}
      <button className="main" disabled={busy}>{busy ? 'One moment' : go}</button>
    </form>
  )
}
const Email = ({ value }: { value?: string }) => <label>Email<input name="email" type="email" autoComplete="email" required defaultValue={value} /></label>
function Password({ fresh, label = 'Password' }: { fresh?: boolean; label?: string }) {
  const [seen, setSeen] = useState(false)
  return (
    <label>{label}
      <span className="secret"><input name="password" type={seen ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} minLength={fresh ? 8 : undefined} maxLength={72} required /><button type="button" onClick={() => setSeen(!seen)}>{seen ? 'Hide' : 'Show'}</button></span>
      {fresh && <small>At least 8 characters.</small>}
    </label>
  )
}

export function Account({ close, first = 'new' }: { close: () => void; first?: Page }) {
  const { user, ways } = useAccount()
  const [page, setPage] = useState<Page>(first)
  const [email, keepEmail] = useState('')
  const [why, setWhy] = useState<Why>('signup')
  const read = (f: FormData) => (keepEmail(String(f.get('email')).trim()), [String(f.get('email')).trim(), String(f.get('password'))] as const)
  const code = (w: Why) => (setWhy(w), setPage('code'))
  if (user && page !== 'password' && page !== 'code') return <Sheet title="Your account" close={close}><Mine close={close} changed={to => (keepEmail(to), code('email_change'))} /></Sheet>
  const entry = page === 'new' || page === 'in'
  return (
    <Sheet title={TITLES[page]} close={close}>
      {page === 'new' && <p>Your decks are saved to your account, so they are on your phone, your PC and here. Everything also works without one.</p>}
      {entry && ways.filter(w => w !== 'email').length > 0 && (
        <div className="account">
          {ways.includes('google') && <button onClick={() => void signInWith('google').catch((e: Error) => toast(e.message))}>Continue with Google</button>}
          {ways.includes('discord') && <button onClick={() => void signInWith('discord').catch((e: Error) => toast(e.message))}>Continue with Discord</button>}
          {ways.includes('email') && <p className="soft">Or with your email</p>}
        </div>
      )}
      {page === 'new' && ways.includes('email') && (
        <Form key="new" go="Create account" send={async f => { const [e, p] = read(f); (await signUp(e, p)) ? code('signup') : close() }}><Email value={email} /><Password fresh /></Form>
      )}
      {page === 'in' && ways.includes('email') && (
        <Form key="in" go="Sign in" send={async f => { const [e, p] = read(f); (await signIn(e, p)) ? (toast('You are signed in'), close()) : code('signup') }}><Email value={email} /><Password /></Form>
      )}
      {page === 'forgot' && (
        <Form key="forgot" go="Send me a code" send={async f => { const [e] = read(f); await forgot(e); code('recovery') }}><p>We send a code to your email. With it you can choose a new password.</p><Email value={email} /></Form>
      )}
      {page === 'code' && (
        <Form key="code" go="Confirm" send={async f => {
          await enterCode(email, String(f.get('code')).replace(/\D/g, ''), why)
          if (why === 'recovery') return setPage('password')
          toast(why === 'signup' ? 'Your account is ready' : 'Your email is changed')
          close()
        }}>
          <p>We sent a code to <strong>{email}</strong>. It can take a minute, and may be in your spam folder. If there is already an account with this email, no new code comes: sign in instead.</p>
          <label>Code<input name="code" className="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" required autoFocus /></label>
          <p><button type="button" className="link" onClick={() => void again(email, why).then(() => toast('A new code is on its way'), (e: Error) => toast(e.message))}>Send a new code</button></p>
        </Form>
      )}
      {page === 'password' && <Form key="password" go="Save new password" send={async f => { await setPassword(String(f.get('password'))); toast('Your new password is saved'); close() }}><Password fresh label="New password" /></Form>}
      <p className="soft">
        {page === 'new' && <>Already have one? <button className="link" onClick={() => setPage('in')}>Sign in</button></>}
        {page === 'in' && <><button className="link" onClick={() => setPage('new')}>Create an account</button>{ways.includes('email') && <> or <button className="link" onClick={() => setPage('forgot')}>get a new password</button></>}</>}
        {(page === 'forgot' || page === 'code') && <button className="link" onClick={() => setPage('in')}>Back to sign in</button>}
      </p>
      {page === 'new' && <p className="soft">We keep your email address and what you save here: decks, versions, the cards you own and your combo notes. Nothing is sold, shared or used for ads. You can delete it all yourself at any time. Decks already on this device are added to your account.</p>}
    </Sheet>
  )
}

const ago = (t: number) => (Date.now() - t < 60000 ? 'just now' : new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))

function Mine({ close, changed }: { close: () => void; changed: (email: string) => void }) {
  const { user, busy, at, wrong } = useAccount()
  const { decks } = useStore()
  const [part, setPart] = useState<'' | 'password' | 'email' | 'out' | 'delete'>('')
  const byMail = user!.identities?.some(i => i.provider === 'email') ?? true
  const leave = async (clean: boolean) => {
    try {
      // Nothing leaves this device unless it is certain to be in the account.
      if (clean && !(await sync())) throw Error('Not everything is in your account yet, so nothing was removed. Check your internet and try again.')
      await signOut()
      if (clean) await emptyDevice()
      close()
      toast('You are signed out')
    } catch (e) { toast((e as Error).message) }
  }
  return (
    <>
      <section>
        <p><strong>{user!.email}</strong></p>
        <p role="status">{busy ? 'Saving your decks.' : wrong || (at ? `${decks.length} ${decks.length === 1 ? 'deck' : 'decks'} saved to your account, ${ago(at)}.` : 'Not saved yet.')}</p>
        <p><button onClick={() => void sync()} disabled={busy}>Save and refresh now</button></p>
      </section>
      <section className="account">
        {byMail && <button aria-expanded={part === 'email'} onClick={() => setPart(part === 'email' ? '' : 'email')}>Change email</button>}
        {part === 'email' && <Form go="Send a code" send={async f => { const e = String(f.get('email')).trim(); await setEmail(e); changed(e) }}><Email /><small>For safety, your old address may get a message to confirm too.</small></Form>}
        {byMail && <button aria-expanded={part === 'password'} onClick={() => setPart(part === 'password' ? '' : 'password')}>Change password</button>}
        {part === 'password' && <Form go="Save new password" send={async f => { await setPassword(String(f.get('password'))); setPart(''); toast('Your new password is saved') }}><Password fresh label="New password" /></Form>}
        <button aria-expanded={part === 'out'} onClick={() => setPart(part === 'out' ? '' : 'out')}>Sign out</button>
        {part === 'out' && <div className="account"><button onClick={() => void leave(false)}>Keep the decks on this device</button><button onClick={() => void leave(true)}>Take the decks off this device</button><button onClick={() => void signOut(true).then(() => (close(), toast('You are signed out on every device')), (e: Error) => toast(e.message))}>Sign out on every device</button></div>}
        <button aria-expanded={part === 'delete'} onClick={() => setPart(part === 'delete' ? '' : 'delete')}>Delete account</button>
        {part === 'delete' && <Form go="Delete my account for good" send={async () => { await deleteAccount(); close(); toast('Your account is deleted. The decks on this device stay.') }}><p>This deletes your account and everything saved in it. It cannot be undone. Decks on this device stay here.</p><label>Type delete<input name="sure" pattern="\s*[Dd][Ee][Ll][Ee][Tt][Ee]\s*" required autoComplete="off" /></label></Form>}
      </section>
    </>
  )
}

/** The button at the top of the first page. It is only there when signing in is possible. */
export function AccountButton() {
  const { user, ways, wrong } = useAccount()
  const [open, setOpen] = useState(false)
  if (!user && !ways.length) return null
  return (
    <>
      <button className={user ? 'plain' : ''} onClick={() => setOpen(true)}>{user ? (wrong ? 'Account: not saved' : 'Account') : 'Sign up or sign in'}</button>
      {open && <Account first={localStorage.getItem('had') ? 'in' : 'new'} close={() => (account.user && localStorage.setItem('had', '1'), setOpen(false))} />}
    </>
  )
}
