// Contact Sync tab: Celia's Contact Vault -> Mailchimp approval queue.
// Talks to the Contact Sync API (ics-contact-sync, `npm run serve` on Railway) at VITE_CONTACT_SYNC_API.
// Sign-in is per person for now (interim, until Microsoft sign-in is approved). Only Celia and Ryan can
// approve or reject; the server enforces that, the buttons here just follow it.
import { useCallback, useEffect, useMemo, useState } from 'react';

const API = (import.meta.env.VITE_CONTACT_SYNC_API ?? '').replace(/\/$/, '') + '/api/contact-sync';
const TOKEN_KEY = 'ics-contact-sync-token';

const TYPE_LABELS = {
  NEW_CONTACT: 'New contact',
  FIELD_UPDATE: 'Field update',
  TAG_ADD: 'Add tag',
  TAG_REMOVE: 'Remove tag',
  READD_ARCHIVED: 'Re-add archived',
  SUPPRESSED_ELSEWHERE: 'Unsubscribed elsewhere',
  EMAIL_CHANGE: 'Email change',
  VAULT_INACTIVE: 'Inactive in vault',
  MC_ONLY: 'In Mailchimp, not in the vault',
  MC_UNSUBSCRIBED: 'Unsubscribed',
  MC_CLEANED: 'Bounced',
  OPERATOR_ON_SUPPLIER: 'Operator on supplier list',
  DUPLICATE_IN_VAULT: 'Duplicate in vault',
  INVALID_EMAIL: 'Invalid email',
};

const OPTION_LABELS = {
  apply: 'Apply as proposed',
  add: 'Add anyway',
  're-add': 'Re-add to audience',
  'remove-tags': 'Remove the tag(s)',
  'update-email': 'Change the email on the existing record',
  'archive-old-add-new': 'Archive old, add new',
  untag: 'Remove vault tags only',
  archive: 'Archive in Mailchimp',
  leave: 'Leave as is',
};

const AUDIENCES = { master: 'ICS Conversations Master', rfp: 'RFP+APL General' };
const FIELDS = [['firstName', 'First'], ['lastName', 'Last'], ['company', 'Company'], ['status', 'Status'], ['tags', 'Tags']];

const s = {
  page: { fontFamily: "'Avenir Next', Avenir, system-ui, sans-serif", color: '#1d1d1f', maxWidth: 1040, margin: '0 auto', padding: 24, textAlign: 'left' },
  tabs: { display: 'flex', gap: 8, margin: '16px 0', flexWrap: 'wrap' },
  tab: (on) => ({ padding: '6px 14px', borderRadius: 999, border: '1px solid #ccc', background: on ? '#1d1d1f' : '#fff', color: on ? '#fff' : '#1d1d1f', cursor: 'pointer' }),
  card: { border: '1px solid #e2e2e2', borderRadius: 10, padding: 16, marginBottom: 12, background: '#fff' },
  badge: (tone) => ({ display: 'inline-block', fontSize: 12, padding: '2px 8px', borderRadius: 6, marginRight: 6,
    background: { Approval: '#fff4d6', 'For Celia': '#e8f0ff', Block: '#ffe3e3', Auto: '#e6f6ea', Skip: '#eee' }[tone] ?? '#eee' }),
  grid: { display: 'grid', gridTemplateColumns: '90px 1fr 1fr', gap: '4px 12px', fontSize: 13, margin: '12px 0' },
  diff: { background: '#fff8c5' },
  btn: (primary) => ({ padding: '6px 14px', borderRadius: 6, border: primary ? 'none' : '1px solid #ccc', background: primary ? '#1d1d1f' : '#fff', color: primary ? '#fff' : '#1d1d1f', cursor: 'pointer' }),
  input: { padding: '8px 10px', borderRadius: 6, border: '1px solid #ccc', fontSize: 14, width: '100%', boxSizing: 'border-box' },
  bulk: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', background: '#f6f6f6', borderRadius: 8, padding: '10px 12px', marginBottom: 12, fontSize: 13 },
};

const show = (v) => (Array.isArray(v) ? v.join(', ') : v ?? '');

// ---- API: bearer token from sign-in; a 401 sends you back to the sign-in form ----
function useApi() {
  const [token, setToken] = useState(() => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } });
  const save = (t) => { try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } setToken(t); };

  const call = useCallback(async (path, { method = 'GET', body } = {}) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== '/login') { save(null); throw new Error('Your sign-in expired. Sign in again.'); }
    if (!res.ok) { const e = new Error(data.error ?? `Request failed (${res.status})`); e.data = data; throw e; }
    return data;
  }, [token]);

  return { token, call, signIn: save, signOut: () => save(null) };
}

function SignIn({ call, onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { onSignedIn((await call('/login', { method: 'POST', body: { email, password } })).token); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return (
    <div style={s.page}>
      <h1 style={{ fontSize: 22, margin: 0 }}>The Kitchen Sync</h1>
      <p style={{ color: '#555', marginTop: 4 }}>Sign in with your ICS email and the Kitchen Sync password Lloyd gave you.</p>
      <form onSubmit={submit} style={{ ...s.card, maxWidth: 360, display: 'grid', gap: 10 }}>
        <label style={{ fontSize: 13 }}>Email<input style={s.input} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label style={{ fontSize: 13 }}>Password<input style={s.input} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <div role="alert" style={{ color: '#b00020', fontSize: 13 }}>{error}</div>}
        <button type="submit" style={s.btn(true)} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

// Which rows this change actually touches, so the card highlights the change itself
// rather than every difference (Mailchimp-only tags are never touched by the sync).
function touchedRows(proposed) {
  if (!proposed || typeof proposed !== 'object') return null;
  const keys = new Set(Object.keys(proposed.fields ?? {}));
  if (proposed.tags?.length || proposed.managedTags?.length) keys.add('tags');
  return keys.size ? keys : null;
}

function Compare({ vault, mailchimp, proposed }) {
  const v = Array.isArray(vault) ? vault[0] ?? {} : vault ?? {};
  const m = mailchimp ?? {};
  const touched = touchedRows(proposed);
  return (
    <div style={s.grid}>
      <b /> <b>Vault</b> <b>Mailchimp</b>
      {FIELDS.map(([k, label]) => {
        const a = show(k === 'status' ? (v.active === undefined ? '' : v.active ? 'active' : 'inactive') : v[k]);
        const b = show(m[k]);
        // Vault "active" and Mailchimp "subscribed" mean the same thing: don't flag it.
        const same = a === b || (k === 'status' && a === 'active' && b === 'subscribed');
        const differs = touched ? touched.has(k) : Boolean(a || b) && !same;
        return [
          <span key={k + 'l'} style={{ color: '#666' }}>{label}</span>,
          <span key={k + 'v'} style={differs ? s.diff : null}>{a || '—'}</span>,
          <span key={k + 'm'} style={differs ? s.diff : null}>{b || '—'}</span>,
        ];
      })}
    </div>
  );
}

// One line per other change waiting for the same contact in the same audience, e.g. "Tag to add: Swingers APL 26/27".
function describe(r) {
  const p = r.proposed ?? {};
  if (p.tags?.length) return `${TYPE_LABELS[r.type] ?? r.type}: ${p.tags.join(', ')}`;
  if (p.fields && Object.keys(p.fields).length) return `${TYPE_LABELS[r.type] ?? r.type}: ${Object.entries(p.fields).map(([k, v]) => `${k} → ${v}`).join(', ')}`;
  return TYPE_LABELS[r.type] ?? r.type;
}

function ChangeCard({ c, canApprove, onDecide, excluded, onToggleExcluded, related = [] }) {
  const [option, setOption] = useState(c.options[0] ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = async (decision) => {
    setBusy(true);
    try { await onDecide(c.id, { decision, option, note }); } finally { setBusy(false); }
  };
  const pending = c.status === 'Pending';

  return (
    <div style={{ ...s.card, opacity: excluded ? 0.6 : 1 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        {pending && canApprove && (
          <label style={{ fontSize: 12, color: '#555' }} title="Leave this one out of the group's bulk action">
            <input type="checkbox" checked={!excluded} onChange={onToggleExcluded} /> include in bulk
          </label>
        )}
        <span style={s.badge(c.outcome)}>{c.held ? 'Held (circuit breaker)' : c.outcome}</span>
        <b>{c.email}</b>{c.audience && <span style={{ color: '#666' }}>· {AUDIENCES[c.audience] ?? c.audience}</span>}
      </div>
      <div style={{ fontSize: 13, color: '#444', marginTop: 4 }}>{c.reason}</div>
      <Compare vault={c.vault} mailchimp={c.mailchimp} proposed={c.proposed} />
      {related.length > 0 && (
        <div style={{ fontSize: 12, color: '#555', background: '#f5f5f5', borderRadius: 6, padding: '6px 10px', margin: '0 0 8px' }}>
          <b>Still open for this contact (separate card):</b> {related.map((r) => `${describe(r)} (${r.status})`).join(' · ')}
        </div>
      )}
      {pending && canApprove && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select value={option} onChange={(e) => setOption(e.target.value)} disabled={busy}>
            {c.options.map((o) => <option key={o} value={o}>{OPTION_LABELS[o] ?? o}</option>)}
          </select>
          <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1, minWidth: 180 }} disabled={busy} />
          <button style={s.btn(true)} disabled={busy} onClick={() => decide('approve')}>Approve</button>
          <button style={s.btn(false)} disabled={busy} onClick={() => decide('reject')}>Reject</button>
        </div>
      )}
      {!pending && (
        <div style={{ fontSize: 12, color: '#666' }}>
          {c.status}{c.decidedBy ? ` by ${c.decidedBy}` : ''}{c.chosenOption ? ` · ${OPTION_LABELS[c.chosenOption] ?? c.chosenOption}` : ''}
          {c.status === 'Approved' && ' · applies on the next morning run'}
          {c.error && <div style={{ color: '#b00020' }}>{c.error}</div>}
        </div>
      )}
    </div>
  );
}

// One action for every included, pending change in a group. Two clicks: pick, then confirm.
function BulkBar({ list, excluded, onBulk }) {
  const targets = list.filter((c) => c.status === 'Pending' && !excluded.has(c.id));
  const options = useMemo(() => [...new Set(targets.flatMap((c) => c.options))], [targets]);
  const [option, setOption] = useState('');
  const [armed, setArmed] = useState(null); // 'approve' | 'reject' | null
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!options.includes(option)) setOption(options[0] ?? ''); }, [options, option]);
  if (!targets.length) return null;

  const fits = option ? targets.filter((c) => c.options.includes(option)).length : targets.length;
  const go = async () => {
    setBusy(true);
    try { await onBulk(targets.map((c) => c.id), { decision: armed, option }); } finally { setBusy(false); setArmed(null); }
  };

  return (
    <div style={s.bulk}>
      <b>All {targets.length} included:</b>
      <select value={option} onChange={(e) => { setOption(e.target.value); setArmed(null); }} disabled={busy}>
        {options.map((o) => <option key={o} value={o}>{OPTION_LABELS[o] ?? o}</option>)}
      </select>
      {!armed ? (
        <>
          <button style={s.btn(true)} disabled={busy} onClick={() => setArmed('approve')}>Approve all…</button>
          <button style={s.btn(false)} disabled={busy} onClick={() => setArmed('reject')}>Reject all…</button>
        </>
      ) : (
        <>
          <span>
            {armed === 'approve' ? `Approve ${fits} with “${OPTION_LABELS[option] ?? option}”` : `Reject ${targets.length}`}
            {armed === 'approve' && fits < targets.length ? ` (${targets.length - fits} don’t offer that option and will be skipped)` : ''}?
          </span>
          <button style={s.btn(true)} disabled={busy} onClick={go}>{busy ? 'Saving…' : 'Yes, do it'}</button>
          <button style={s.btn(false)} disabled={busy} onClick={() => setArmed(null)}>Cancel</button>
        </>
      )}
      <span style={{ color: '#666' }}>Untick “include in bulk” on any card to leave it out.</span>
    </div>
  );
}

// ---- Weekly vault export: drag & drop ----
function guessScope(name, programs) {
  const n = name.toLowerCase();
  if (/\ball\b|all[ _-]?programs/.test(n)) return 'all';
  return programs.find((p) => n.includes(p.toLowerCase())) ?? '';
}

function UploadPanel({ call, programs, onDone }) {
  const [files, setFiles] = useState([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null);
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);
  const running = job?.status === 'running';

  // The sync runs on the server after the file is saved and takes a few minutes: check on it every 5 seconds.
  // Also picks up a sync that is still running when the page is opened or reloaded.
  useEffect(() => {
    let stop = false;
    let timer;
    const check = async () => {
      try {
        const { job: j } = await call('/upload/status');
        if (stop) return;
        setJob((prev) => {
          if (prev?.status === 'running' && j?.status !== 'running') onDone();
          return j;
        });
        if (j?.status === 'running') timer = setTimeout(check, 5000);
      } catch { if (!stop) timer = setTimeout(check, 10000); }
    };
    if (!job || running) check();
    return () => { stop = true; clearTimeout(timer); };
  }, [call, running]); // eslint-disable-line react-hooks/exhaustive-deps

  const addFiles = async (list) => {
    setSaved(null); setError(null);
    const csvs = [...list].filter((f) => /\.csv$/i.test(f.name));
    if (!csvs.length) { setError({ error: 'Drop the .csv file from the vault\'s Export CSV button.' }); return; }
    const read = await Promise.all(csvs.map(async (f) => ({ name: f.name, text: await f.text(), scope: guessScope(f.name, programs) })));
    setFiles((cur) => [...cur.filter((c) => !read.some((r) => r.name === c.name)), ...read]);
  };
  const setScope = (name, scope) => setFiles((cur) => cur.map((f) => (f.name === name ? { ...f, scope } : f)));
  const remove = (name) => setFiles((cur) => cur.filter((f) => f.name !== name));

  const submit = async () => {
    setBusy(true); setError(null); setSaved(null);
    try {
      const out = await call('/upload', { method: 'POST', body: { files: files.map(({ scope, text }) => ({ scope, text })) } });
      setSaved(out.saved); setJob(out.job); setFiles([]);
    } catch (e) { setError(e.data ?? { error: e.message }); }
    finally { setBusy(false); }
  };

  const ready = files.length > 0 && files.every((f) => f.scope) && !running;
  const box = (bg) => ({ marginTop: 12, fontSize: 13, background: bg, borderRadius: 8, padding: 12 });
  const time = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  return (
    <section style={{ ...s.card, marginTop: 8 }} aria-labelledby="upload-title">
      <h2 id="upload-title" style={{ fontSize: 15, margin: '0 0 4px', letterSpacing: '0.14em', textTransform: 'uppercase' }}>Weekly vault export</h2>
      <p style={{ fontSize: 13, color: '#555', margin: '0 0 12px' }}>
        In the Contact Vault, choose All programs and click Export CSV, then drop the file here. It is checked and saved right away, then synced in the background (a few minutes); on Mondays the weekly report goes out when the sync finishes.
      </p>
      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
        style={{ display: 'block', border: `2px dashed ${over ? '#1d1d1f' : '#bbb'}`, borderRadius: 10, padding: 28, textAlign: 'center', cursor: 'pointer', background: over ? '#f4f1ec' : '#fafafa', fontSize: 14 }}
      >
        Drag the CSV here, or <u>choose a file</u>
        <input type="file" accept=".csv,text/csv" multiple style={{ display: 'none' }} onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      </label>

      {files.map((f) => (
        <div key={f.name} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10, fontSize: 13 }}>
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
          <label style={{ color: '#555' }}>
            Covers{' '}
            <select value={f.scope} onChange={(e) => setScope(f.name, e.target.value)} disabled={busy}>
              <option value="">Choose…</option>
              <option value="all">All programs</option>
              {programs.map((p) => <option key={p} value={p}>{p} only</option>)}
            </select>
          </label>
          <button type="button" style={s.btn(false)} onClick={() => remove(f.name)} disabled={busy} aria-label={`Remove ${f.name}`}>Remove</button>
        </div>
      ))}

      {files.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <button type="button" style={s.btn(true)} disabled={!ready || busy} onClick={submit}>{busy ? 'Saving…' : 'Save & sync'}</button>
          {running && <span style={{ fontSize: 12, color: '#666', marginLeft: 8 }}>Wait for the current sync to finish.</span>}
          {!running && !files.every((f) => f.scope) && <span style={{ fontSize: 12, color: '#666', marginLeft: 8 }}>Pick what each file covers.</span>}
        </div>
      )}

      {error && (
        <div role="alert" style={{ marginTop: 12, color: '#b00020', fontSize: 13 }}>
          {error.error}
          {error.details && <ul style={{ margin: '4px 0 0 18px' }}>{error.details.map((d) => <li key={d}>{d}</li>)}</ul>}
        </div>
      )}
      {saved?.warnings?.length > 0 && (
        <ul style={{ margin: '8px 0 0 18px', fontSize: 13 }}>{saved.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      )}
      {running && (
        <div role="status" style={box('#fff4d6')}>
          <b>Saved {job.contacts} contacts</b> ({job.files}). Syncing now, started {time(job.startedAt)} by {job.by}. This takes a few minutes; you can leave this page and come back.
        </div>
      )}
      {job?.status === 'done' && (
        <div role="status" style={box('#e6f6ea')}>
          <b>Last upload synced</b> ({job.files}, {job.contacts} contacts, finished {time(job.finishedAt)}). Sync: {job.run?.status}
          {job.run?.counts && <> · {job.run.counts.applied} applied · {job.run.counts.queued} waiting for approval · {job.run.counts.forCelia} for Celia</>}
          {job.report && <div>{job.report.skipped ? `Weekly report: ${job.report.skipped}.` : 'Weekly report sent.'}</div>}
          {job.run?.log?.length > 0 && <details style={{ marginTop: 6 }}><summary>Run log</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{job.run.log.join('\n')}</pre></details>}
        </div>
      )}
      {job?.status === 'failed' && (
        <div role="alert" style={box('#ffe3e3')}>
          <b>The export was saved, but the sync failed</b> ({time(job.finishedAt)}): {job.error}. The next morning run will try again; Lloyd can check the Railway logs.
        </div>
      )}
    </section>
  );
}

export default function ContactSync() {
  const { token, call, signIn, signOut } = useApi();
  const [view, setView] = useState('pending');
  const [me, setMe] = useState(null);
  const [rows, setRows] = useState([]);
  const [excluded, setExcluded] = useState(() => new Set());
  const [openGroups, setOpenGroups] = useState(() => new Set());
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setError(''); setLoading(true);
    try {
      const [m, r] = await Promise.all([call('/me'), call(`/changes?view=${view}`)]);
      setMe(m); setRows(r);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [token, call, view]);
  useEffect(() => { load(); }, [load]);

  const replace = (decided) => {
    const byId = new Map(decided.map((d) => [d.id, d]));
    setRows((rs) => (view === 'pending' ? rs.filter((r) => !byId.has(r.id)) : rs.map((r) => byId.get(r.id) ?? r)));
  };

  const onDecide = async (id, body) => {
    setError(''); setNotice('');
    try { replace([await call(`/changes/${id}/decision`, { method: 'POST', body })]); }
    catch (e) { setError(e.message); }
  };

  const onBulk = async (ids, { decision, option }) => {
    setError(''); setNotice('');
    try {
      const out = await call('/changes/decisions', { method: 'POST', body: { ids, decision, option } });
      replace(out.decided);
      setNotice(`${out.decided.length} decided${out.skipped.length ? `, ${out.skipped.length} skipped (no longer pending, or that option doesn't apply)` : ''}.`);
    } catch (e) { setError(e.message); }
  };

  const toggleExcluded = (id) => setExcluded((cur) => { const n = new Set(cur); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const q = search.trim().toLowerCase();
  const grouped = useMemo(() => {
    const g = {};
    for (const r of rows) {
      if (q) {
        const v = Array.isArray(r.vault) ? r.vault[0] ?? {} : r.vault ?? {};
        const hay = [r.email, v.firstName, v.lastName, v.company, r.mailchimp?.firstName, r.mailchimp?.lastName, r.mailchimp?.company].join(' ').toLowerCase();
        if (!hay.includes(q)) continue;
      }
      (g[r.type] ??= []).push(r);
    }
    return Object.entries(g);
  }, [rows, q]);
  const isOpen = (type) => Boolean(q) || openGroups.has(type);
  const toggleGroup = (type) => setOpenGroups((cur) => { const n = new Set(cur); n.has(type) ? n.delete(type) : n.add(type); return n; });

  const byContact = useMemo(() => {
    const m = new Map();
    for (const r of rows) { const k = `${r.email}|${r.audience ?? ''}`; (m.get(k) ?? m.set(k, []).get(k)).push(r); }
    return m;
  }, [rows]);
  const DONE = new Set(['Applied', 'Rejected', 'Superseded']);
  const relatedTo = (c) => (byContact.get(`${c.email}|${c.audience ?? ''}`) ?? []).filter((r) => r.id !== c.id && !DONE.has(r.status));

  if (!token) return <SignIn call={call} onSignedIn={signIn} />;

  return (
    <div style={s.page}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontSize: 12, color: '#666' }}>
          {me?.email} · <button onClick={signOut} style={{ background: 'none', border: 'none', textDecoration: 'underline', cursor: 'pointer', color: '#666', padding: 0 }}>Sign out</button>
        </span>
      </div>
      <p style={{ color: '#555', margin: '4px 0 0' }}>
        Celia's Contact Vault → Mailchimp. {me?.canApprove ? 'You can approve or reject changes. Approved changes apply on the next morning run.' : 'View only. Celia and Ryan approve changes.'}
      </p>
      {me?.canUpload && <UploadPanel call={call} programs={me.programs ?? []} onDone={load} />}
      <div style={s.tabs}>
        {[['pending', 'Waiting for approval'], ['open', 'All open'], ['recent', 'Last 14 days']].map(([k, label]) => (
          <button key={k} style={s.tab(view === k)} onClick={() => setView(k)}>{label}</button>
        ))}
      </div>
      {error && <div role="alert" style={{ color: '#b00020', marginBottom: 12 }}>{error}</div>}
      {notice && <div role="status" style={{ background: '#e6f6ea', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 13 }}>{notice}</div>}
      {loading && <p style={{ color: '#666' }}>Loading…</p>}
      {!loading && rows.length === 0 && <p style={{ color: '#666' }}>Nothing here.</p>}
      {rows.length > 0 && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '4px 0 8px' }}>
          <input type="search" placeholder="Find a contact: email, name or company" value={search} onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1, minWidth: 240, padding: '6px 10px', border: '1px solid #ccc', borderRadius: 6 }} />
          <button style={s.btn(false)} onClick={() => setOpenGroups(new Set(grouped.map(([t]) => t)))}>Expand all</button>
          <button style={s.btn(false)} onClick={() => setOpenGroups(new Set())}>Collapse all</button>
        </div>
      )}
      {!loading && rows.length > 0 && grouped.length === 0 && <p style={{ color: '#666' }}>No matches for “{search}”.</p>}
      {grouped.map(([type, list]) => (
        <section key={type} style={{ borderTop: '1px solid #e6e6e6' }}>
          <button onClick={() => toggleGroup(type)} aria-expanded={isOpen(type)}
            style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 8, background: 'none', border: 'none', padding: '12px 2px', cursor: 'pointer', fontSize: 15, fontWeight: 700, textAlign: 'left' }}>
            <span style={{ display: 'inline-block', width: 14, transform: isOpen(type) ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }}>▸</span>
            {TYPE_LABELS[type] ?? type}
            <span style={{ fontWeight: 400, color: '#666' }}>({list.length})</span>
          </button>
          {isOpen(type) && <>
          {me?.canApprove && <BulkBar list={list} excluded={excluded} onBulk={onBulk} />}
          {list.map((c) => (
            <ChangeCard key={c.id} c={c} canApprove={me?.canApprove} onDecide={onDecide}
              excluded={excluded.has(c.id)} onToggleExcluded={() => toggleExcluded(c.id)} related={relatedTo(c)} />
          ))}
          </>}
        </section>
      ))}
    </div>
  );
}
