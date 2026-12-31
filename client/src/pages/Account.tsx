import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, KeyRound, Leaf, LockKeyhole, Phone, UserRound } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../state/auth';
import { ApiError } from '../lib/api';

export default function AccountPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const next = params.get('next') || (auth.user?.role === 'ADMIN' ? '/admin' : auth.user?.role === 'DELIVERY' ? '/delivery' : '/account');
  const [mode, setMode] = useState<'login' | 'register' | 'otp'>(() => location.pathname === '/register' ? 'register' : 'login');
  const [name, setName] = useState('');
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [demoCode, setDemoCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (auth.user) return <div className="page-wrap account-home"><div className="account-welcome"><span className="eyebrow"><i /> YOUR FRESHDROP</span><h1>Good to see you, <em>{auth.user.name.split(' ')[0]}.</em></h1><p>Your market is right where you left it.</p><div className="account-actions"><Link to="/orders" className="button button-dark">My orders <ArrowRight size={14} /></Link>{auth.user.role === 'ADMIN' ? <Link to="/admin" className="button button-light">Admin dashboard <ArrowRight size={14} /></Link> : null}{auth.user.role === 'DELIVERY' ? <Link to="/delivery" className="button button-light">Delivery dashboard <ArrowRight size={14} /></Link> : null}<button className="text-button" onClick={() => { void auth.signOut(); }}>Sign out</button></div></div><div className="account-card"><div className="account-card-icon"><UserRound /></div><b>{auth.user.name}</b><span>{auth.user.email || auth.user.phone}</span><span className="role-pill">{auth.user.role.toLowerCase()}</span><Link to="/account/addresses">Manage addresses <ArrowRight size={12} /></Link></div></div>;

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      if (mode === 'login') await auth.signIn(identity, password);
      if (mode === 'register') await auth.register({ name, email: identity, password });
      if (mode === 'otp') await auth.verifyOtp(identity, code, name || undefined);
      navigate(next, { replace: true });
    } catch (reason) { setError(reason instanceof ApiError ? reason.message : 'We could not sign you in. Try again.'); }
    finally { setBusy(false); }
  }
  async function sendCode() {
    setError(''); setBusy(true);
    try { const result = await auth.sendOtp(identity); setSent(true); setDemoCode(result.developmentCode || ''); }
    catch (reason) { setError(reason instanceof ApiError ? reason.message : 'We could not send that code.'); }
    finally { setBusy(false); }
  }
  return <div className="page-wrap auth-page"><div className="auth-art"><span className="eyebrow"><i /> A GOOD PLACE TO COME BACK TO</span><h1>The little things<br />are <em>taken care of.</em></h1><p>One sign-in for your baskets, your addresses, and all the good things on their way.</p><div className="auth-art-image"><span>✳</span><b>Fresh, fast,<br />and always nearby.</b></div></div><div className="auth-card"><div className="auth-card-icon"><Leaf size={19} /></div><span className="eyebrow"><i /> {mode === 'register' ? 'A FRESH START' : 'WELCOME BACK'}</span><h2>{mode === 'register' ? 'Make it yours.' : mode === 'otp' ? 'One little code.' : 'Come on in.'}</h2><p className="auth-intro">{mode === 'register' ? 'Create your Freshdrop account to save your good things.' : mode === 'otp' ? 'A quick code, and we’ll get right to it.' : 'Sign in and pick up where your kitchen left off.'}</p>
    <form onSubmit={submit} className="auth-form">{mode === 'register' || mode === 'otp' ? <label>Your name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Aanya Mehta" autoComplete="name" required={mode === 'register'} /></label> : null}<label>{mode === 'register' ? 'Email address' : mode === 'otp' ? 'Phone number' : 'Email or phone'}<input value={identity} onChange={(event) => setIdentity(event.target.value)} type={mode === 'register' || identity.includes('@') ? 'email' : 'text'} placeholder={mode === 'otp' ? '+91 98765 43210' : mode === 'register' ? 'you@example.com' : 'you@example.com or phone'} autoComplete="username" required /></label>{mode === 'login' || mode === 'register' ? <label>Password<span className="input-with-icon"><input value={password} onChange={(event) => setPassword(event.target.value)} type="password" minLength={8} placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required /><LockKeyhole size={15} /></span></label> : sent ? <label>Six-digit code<span className="input-with-icon"><input value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" maxLength={6} placeholder="000000" required /><KeyRound size={15} /></span></label> : null}
    {error ? <div className="form-error">{error}</div> : null}{demoCode ? <div className="form-hint">Development code: <b>{demoCode}</b></div> : null}
    {mode === 'otp' && !sent ? <button className="button button-dark auth-submit" type="button" onClick={() => void sendCode()} disabled={busy}><Phone size={14} /> {busy ? 'Sending…' : 'Send sign-in code'}</button> : <button className="button button-dark auth-submit" disabled={busy}>{busy ? 'One moment…' : mode === 'register' ? 'Create my account' : mode === 'otp' ? 'Verify and continue' : 'Sign in'} <ArrowRight size={14} /></button>}</form>
    <div className="auth-switch">{mode === 'login' ? <><button onClick={() => { setMode('otp'); setSent(false); setDemoCode(''); setError(''); }}>Use a phone code instead</button><span>New to Freshdrop? <button onClick={() => { setMode('register'); setError(''); }}>Create an account</button></span></> : <button onClick={() => { setMode('login'); setError(''); setSent(false); setDemoCode(''); }}>Back to sign in</button>}</div>
    <div className="auth-secure"><LockKeyhole size={12} /> Your account and order details stay private.</div>
  </div></div>;
}

export function AccountAddressesPage() {
  const auth = useAuth();
  const [addresses, setAddresses] = useState<Array<{id:string; label:string; line1:string; line2?:string; city:string; state:string; postalCode:string; isDefault:boolean}>>([]);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ label: 'Home', line1: '', line2: '', city: 'Mumbai', state: 'Maharashtra', postalCode: '', isDefault: true });
  async function load() { try { const result = await (await import('../lib/api')).api<{addresses: typeof addresses}>('/addresses'); setAddresses(result.addresses); } catch { setNotice('The address book needs the Freshdrop API.'); } }
  useEffect(() => { if (auth.user) void load(); }, [auth.user?.id]);
  async function submit(event: FormEvent) { event.preventDefault(); try { await (await import('../lib/api')).api('/addresses', { method:'POST', body: JSON.stringify(form) }); setNotice('Address saved.'); setForm({ ...form, line1:'', line2:'', postalCode:'' }); await load(); } catch (reason) { setNotice(reason instanceof Error ? reason.message : 'Could not save that address.'); } }
  if (!auth.user) return <div className="page-wrap empty-state"><h1>Sign in to manage your addresses.</h1><Link to="/login" className="button button-dark">Sign in <ArrowRight size={14} /></Link></div>;
  return <div className="page-wrap addresses-page"><div className="section-head"><div><span className="eyebrow"><i /> YOUR DROP-OFF SPOTS</span><h1>Addresses <em>that feel like home.</em></h1></div></div><div className="address-layout"><div className="address-list">{addresses.map((address) => <article className="address-card" key={address.id}><span className="address-card-icon">⌂</span><div><b>{address.label} {address.isDefault ? <small>DEFAULT</small> : null}</b><p>{address.line1}{address.line2 ? `, ${address.line2}` : ''}<br />{address.city}, {address.state} {address.postalCode}</p></div></article>)}</div><form className="address-form panel" onSubmit={submit}><h2>Add a new spot</h2>{[['label','Label'],['line1','Address line'],['line2','Apartment / suite'],['city','City'],['state','State'],['postalCode','Postal code']].map(([key,label]) => <label key={key}>{label}<input value={form[key as keyof typeof form] as string} onChange={(event) => setForm({ ...form, [key]:event.target.value })} required={['label','line1','city','state','postalCode'].includes(key)} /></label>)}<button className="button button-dark">Save address <ArrowRight size={14} /></button>{notice ? <div className="form-hint">{notice}</div> : null}</form></div></div>;
}
