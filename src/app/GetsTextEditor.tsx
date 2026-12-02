import { useEffect, useId, useRef, useState } from 'react';
import { getsEditorDb, EDITABLE_CONTENT } from './getsEditorDb';

const SIZE_OPTIONS = [14, 16, 18, 20, 24, 28, 32, 36, 42];
const TEXT_COLORS = [
  { name: 'Café', hex: '#5C4033' },
  { name: 'Café oscuro', hex: '#3E2723' },
  { name: 'Dorado', hex: '#B8860B' },
  { name: 'Negro', hex: '#222222' },
  { name: 'Gris', hex: '#64748B' },
  { name: 'Azul', hex: '#1D4ED8' },
  { name: 'Verde', hex: '#166534' },
  { name: 'Rojo', hex: '#B91C1C' },
  { name: 'Blanco', hex: '#FFFFFF' },
];
function validColor(color: unknown): color is string {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color);
}
function ColorChooser({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  return <div className="my-3 rounded-xl border border-[#E7D9C8] p-3">
    <p className="mb-2 text-sm font-semibold">Color del texto</p>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => onChange(null)} className="rounded-lg border px-3 py-2 text-sm">Original</button>
      {TEXT_COLORS.map(color => <button key={color.hex} type="button" title={color.name} aria-label={color.name}
        aria-pressed={value === color.hex} onClick={() => onChange(color.hex)}
        className={`h-9 w-9 rounded-full border-2 ${value === color.hex ? 'ring-2 ring-offset-2 ring-[#8B4513]' : ''}`}
        style={{ backgroundColor: color.hex }} />)}
      <label className="flex items-center gap-2 text-sm">Otro color <input type="color" aria-label="Elegir otro color" value={value ?? '#5C4033'} onChange={e => onChange(e.target.value)} className="h-9 w-12 cursor-pointer" /></label>
    </div>
    <p className="mt-2 text-xs text-[#755E51]">Original conserva el color del diseño.</p>
  </div>;
}

const RICH_TEXT_PREFIX = 'gets-rich-v1:';
const INLINE_TAGS = new Map([
  ['b', 'strong'], ['strong', 'strong'], ['i', 'em'], ['em', 'em'],
  ['u', 'u'], ['strike', 's'], ['s', 's'], ['sub', 'sub'], ['sup', 'sup'],
]);

function escapeText(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function cleanInlineHtml(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  function render(node: Node): string {
    if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent ?? '');
    if (!(node instanceof Element)) return '';
    const name = node.localName;
    if (['script', 'style', 'template'].includes(name)) return '';
    if (name === 'br') return '<br>';
    const text = Array.from(node.childNodes, render).join('');
    if (name === 'div' || name === 'p') return (node.previousSibling ? '<br>' : '') + (text === '<br>' ? '' : text);
    const tag = INLINE_TAGS.get(name);
    return tag && text ? `<${tag}>${text}</${tag}>` : text;
  }
  return Array.from(template.content.childNodes, render).join('');
}

function formattedHtml(value: string) {
  if (value.startsWith(RICH_TEXT_PREFIX)) return cleanInlineHtml(value.slice(RICH_TEXT_PREFIX.length));
  return escapeText(value).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\r?\n/g, '<br>');
}

function renderFormatted(value: string) {
  return <span dangerouslySetInnerHTML={{ __html: formattedHtml(value) }} />;
}

const FORMAT_BUTTONS = [
  { command: 'bold', label: 'Negrita', icon: 'N', style: 'font-bold' },
  { command: 'italic', label: 'Cursiva', icon: 'C', style: 'italic' },
  { command: 'underline', label: 'Subrayado', icon: 'S', style: 'underline' },
  { command: 'strikeThrough', label: 'Tachado', icon: 'abc', style: 'line-through' },
  { command: 'subscript', label: 'Subíndice', icon: 'x₂', style: '' },
  { command: 'superscript', label: 'Superíndice', icon: 'x²', style: '' },
  { command: 'removeFormat', label: 'Quitar formato', icon: '', style: '' },
] as const;

function FormatTextField({ value, onChange, label, compact = false }: {
  value: string; onChange: (value: string) => void; label: string; compact?: boolean;
}) {
  const field = useRef<HTMLSpanElement>(null);
  const savedValue = useRef<string | undefined>(undefined);
  const selection = useRef<Range | null>(null);
  const hintId = useId();

  useEffect(() => {
    if (!field.current || savedValue.current === value) return;
    field.current.innerHTML = formattedHtml(value);
    savedValue.current = value;
    selection.current = null;
  }, [value]);

  function rememberSelection() {
    const current = window.getSelection();
    if (!current?.rangeCount || !field.current?.contains(current.getRangeAt(0).commonAncestorContainer)) return;
    selection.current = current.getRangeAt(0).cloneRange();
  }

  function publishDraft() {
    if (!field.current) return;
    const html = cleanInlineHtml(field.current.innerHTML);
    const next = field.current.textContent?.trim() ? RICH_TEXT_PREFIX + html : '';
    savedValue.current = next;
    onChange(next);
    rememberSelection();
  }

  function apply(command: string) {
    const editor = field.current;
    const range = selection.current;
    const current = window.getSelection();
    if (!editor || !range || !current || !editor.contains(range.commonAncestorContainer)) return;
    editor.focus();
    current.removeAllRanges();
    current.addRange(range);
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(command);
    publishDraft();
  }

  return <span className="block space-y-2 text-left font-sans text-base font-normal not-italic text-[#5C4033]">
    <span className="flex flex-wrap gap-1 rounded-lg border border-[#E7D9C8] bg-[#FCF8F2] p-2" role="group" aria-label="Formato de texto">
      {FORMAT_BUTTONS.map(({ command, label, icon, style }) => <button
        key={command}
        type="button"
        title={label}
        aria-label={label}
        onMouseDown={event => { rememberSelection(); event.preventDefault(); }}
        onClick={() => apply(command)}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2.5 text-sm hover:bg-[#F0E1D0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8B4513]"
      >
        {icon && <span className={style} aria-hidden="true">{icon}</span>}{label}
      </button>)}
    </span>
    <span id={hintId} className="block text-sm text-[#755E51]">Selecciona el texto y elige un formato.</span>
    <span ref={field} contentEditable suppressContentEditableWarning role="textbox" aria-label={label} aria-describedby={hintId} aria-multiline="true"
      className={`block w-full whitespace-pre-wrap rounded-xl border border-[#E7D9C8] bg-white p-3 text-base leading-relaxed focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8B4513] ${compact ? 'min-h-20' : 'min-h-36'}`}
      onKeyUp={rememberSelection} onPointerUp={rememberSelection} onBlur={rememberSelection} onInput={publishDraft}
      onPaste={event => { event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain')); publishDraft(); }}
      onDrop={event => event.preventDefault()}
    />
  </span>;
}

function useGetsAdmin() {
  const [authorized, setAuthorized] = useState(false);
  useEffect(() => {
    let active = true;
    const check = async () => {
      const { data: { user } } = await getsEditorDb.auth.getUser();
      if (!user) { if (active) setAuthorized(false); return; }
      const { data } = await getsEditorDb.from('gets_admins').select('user_id').eq('user_id', user.id).maybeSingle();
      if (active) setAuthorized(!!data);
    };
    void check();
    const { data } = getsEditorDb.auth.onAuthStateChange(() => { void check(); });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  return authorized;
}
export function EditableText({ contentKey, fallback }: { contentKey: string; fallback: string }) {
  const authorized = useGetsAdmin();
  const [value, setValue] = useState(fallback);
  const [draft, setDraft] = useState(fallback);
  const [fontSize, setFontSize] = useState<number | null>(null);
  const [fontColor, setFontColor] = useState<string | null>(null);
  const [draftColor, setDraftColor] = useState<string | null>(null);
  const [draftSize, setDraftSize] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getsEditorDb.from('gets_content').select('body').eq('key', contentKey).maybeSingle()
      .then(({ data }) => {
        if (!active || data?.body == null) return;
        try {
          const parsed = JSON.parse(data.body);
          if (parsed && typeof parsed.text === 'string') {
            setValue(parsed.text); setDraft(parsed.text);
            if (SIZE_OPTIONS.includes(parsed.size)) setFontSize(parsed.size);
            if (validColor(parsed.color)) setFontColor(parsed.color);
            return;
          }
        } catch { /* legacy plain text */ }
        setValue(data.body); setDraft(data.body);
      });
    return () => { active = false; };
  }, [contentKey]);
  async function save() {
    setSaving(true); setError('');
    const { data: { user } } = await getsEditorDb.auth.getUser();
    if (!user) { setError('Inicia sesión de nuevo.'); setSaving(false); return; }
    const body = JSON.stringify({ text: draft, size: draftSize, color: draftColor });
    const { error: saveError } = await getsEditorDb.from('gets_content').upsert({
      key: contentKey, body, updated_at: new Date().toISOString(), updated_by: user.id,
    }, { onConflict: 'key' });
    setSaving(false);
    if (saveError) { setError('No se pudo guardar.'); return; }
    setValue(draft); setFontSize(draftSize); setFontColor(draftColor); setEditing(false);
  }
  return <span className="relative inline max-w-full align-baseline">
    {!editing ? <>
      <span style={{ ...(fontSize ? { fontSize: fontSize + 'px' } : {}), ...(fontColor ? { color: fontColor } : {}), whiteSpace: 'pre-line' }}>{renderFormatted(value)}</span>
      {authorized && <button type="button" aria-label="Editar texto" onClick={() => { setDraft(value); setDraftSize(fontSize); setDraftColor(fontColor); setEditing(true); }}
        className="ml-2 inline-flex align-middle rounded-md border border-[#8B4513]/30 bg-[#FFF8ED] px-1.5 py-0.5 text-xs font-sans not-italic font-semibold text-[#8B4513] hover:bg-[#F5E9DA]">✎ Editar</button>}
    </> : <span className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 text-left not-italic font-sans text-base font-normal text-[#5C4033]" role="dialog" aria-modal="true" aria-label="Editar texto"><span className="block w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 md:p-8 shadow-2xl">
      <div className="flex flex-wrap gap-2 mb-2">
        <label className="text-sm">Tamaño <select aria-label="Tamaño de letra" className="rounded border px-2 py-1" value={draftSize ?? ""} onChange={e => setDraftSize(e.target.value ? Number(e.target.value) : null)}><option value="">Original</option>
          {SIZE_OPTIONS.map(size => <option key={size} value={size}>{size} px</option>)}
        </select></label>
      </div>
      <ColorChooser value={draftColor} onChange={setDraftColor} />
      <FormatTextField label="Editar texto" value={draft} onChange={setDraft} />
      <span className="flex flex-wrap gap-2 mt-2">
        <button type="button" disabled={saving} onClick={() => void save()} className="rounded-md bg-[#8B4513] px-3 py-2 text-sm text-white disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" onClick={() => { setEditing(false); setError(''); }} className="rounded-md border border-[#E7D9C8] px-3 py-2 text-sm text-[#5C4033]">Cancelar</button>
      </span>
      {error && <span role="alert" className="block mt-2 text-sm text-red-700">{error}</span>}
    </span></span>}
  </span>;
}

export function EditableList({ listKey, items, compact = false }: { listKey: string; items: string[]; compact?: boolean }) {
  const authorized = useGetsAdmin();
  const [entries, setEntries] = useState(items);
  const [draft, setDraft] = useState(items);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getsEditorDb.from('gets_content').select('body').eq('key', listKey).maybeSingle().then(({ data }) => {
      if (!active || !data?.body) return;
      try { const parsed = JSON.parse(data.body); if (Array.isArray(parsed) && parsed.every(x => typeof x === 'string')) { setEntries(parsed); setDraft(parsed); } } catch { /* keep defaults */ }
    });
    return () => { active = false; };
  }, [listKey]);
  async function save() {
    setSaving(true); setError('');
    const { data: { user } } = await getsEditorDb.auth.getUser();
    if (!user) { setSaving(false); setError('Inicia sesión de nuevo.'); return; }
    const clean = draft.filter(x => x.trim());
    const { error: saveError } = await getsEditorDb.from('gets_content').upsert({ key: listKey, body: JSON.stringify(clean), updated_by: user.id, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setSaving(false);
    if (saveError) { setError('No se pudieron guardar las viñetas.'); return; }
    setEntries(clean); setDraft(clean); setEditing(false);
  }
  return <div>
    <ul className={compact ? "space-y-2 list-disc pl-5 text-gray-600" : "space-y-5 list-disc pl-7 md:pl-9 text-[#5C4033]"}>
      {entries.map((entry, index) => <li key={index} className={compact ? "pl-0 text-xs md:text-sm leading-relaxed" : "pl-2 text-lg md:text-xl leading-relaxed"}><span>{renderFormatted(entry)}</span></li>)}
    </ul>
    {authorized && <div className="mt-5">
      {!editing ? <button type="button" onClick={() => { setDraft([...entries]); setEditing(true); }} className="rounded-lg border border-[#C5A37E] bg-white px-4 py-2 text-sm text-[#8B4513]">✎ Editar esquema y añadir viñetas</button> : <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Editar lista"><div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 md:p-8 shadow-2xl space-y-5">
        <h2 className="text-2xl font-semibold text-[#5C4033]">Editar lista</h2>
        <p className="text-sm text-[#755E51]">Modifica cada punto como si fuera un documento. También puedes agregar más.</p>
        {draft.map((item, index) => <div key={index} className="rounded-xl border border-[#E7D9C8] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3"><strong className="text-[#5C4033]">Punto {index + 1}</strong><button type="button" className="text-sm text-red-700 underline" onClick={() => setDraft(v => v.filter((_, i) => i !== index))}>Eliminar punto</button></div>
          <FormatTextField compact label={'Texto del punto ' + (index + 1)} value={item} onChange={value => setDraft(v => v.map((x, i) => i === index ? value : x))} />
        </div>)}
        <button type="button" onClick={() => setDraft(v => [...v, ''])} className="w-full rounded-xl border-2 border-dashed border-[#C5A37E] p-4 text-[#8B4513] font-semibold">+ Añadir otro punto</button>
        <div className="flex flex-wrap gap-3 border-t pt-4">
          <button type="button" disabled={saving} onClick={() => void save()} className="rounded-xl bg-[#8B4513] px-6 py-3 text-white font-semibold">{saving ? 'Guardando…' : 'Guardar cambios'}</button>
          <button type="button" onClick={() => { setEditing(false); setError(''); }} className="rounded-xl border px-6 py-3 text-[#5C4033]">Cancelar</button>
        </div>
        {error && <p role="alert" className="text-red-700">{error}</p>}
      </div></div>}
    </div>}
  </div>;
}

function parseTextBody(body: string): { text: string; size?: number; color?: string } {
  try {
    const parsed = JSON.parse(body);
    if (typeof parsed?.text === 'string') return parsed;
  } catch { /* legacy plain text */ }
  return { text: body };
}

export function GetsTextEditor() {
  const [session, setSession] = useState<Awaited<ReturnType<typeof getsEditorDb.auth.getSession>>['data']['session']>(null);
  const [allowed, setAllowed] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    getsEditorDb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = getsEditorDb.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let active = true;
    setAllowed(false);
    if (!session) return;
    getsEditorDb.from('gets_admins').select('user_id').eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => { if (active) setAllowed(!!data); });
    return () => { active = false; };
  }, [session?.user.id]);
  useEffect(() => {
    if (!allowed) return;
    getsEditorDb.from('gets_content').select('key,body').then(({ data, error }) => {
      if (error) { setMessage('No se pudieron cargar los textos.'); return; }
      const saved = Object.fromEntries((data || []).map(row => [row.key, row.body]));
      setValues(Object.fromEntries(EDITABLE_CONTENT.map(item => [item.key, saved[item.key] ?? item.defaultText])));
    });
  }, [allowed]);

  async function authenticate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage('');
    const result = mode === 'signup'
      ? await getsEditorDb.auth.signUp({ email: email.trim(), password })
      : await getsEditorDb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    if (mode === 'signup') {
      if (result.data.session) window.location.assign('/nosotros');
      else setMessage('Cuenta creada. Si ya está activa, inicia sesión; de lo contrario, revisa su estado en Supabase.');
    } else window.location.assign('/nosotros');
  }

  async function save(key: string) {
    setBusy(true); setMessage('');
    const { error } = await getsEditorDb.from('gets_content').upsert({
      key, body: values[key] ?? '', updated_at: new Date().toISOString(), updated_by: session?.user.id,
    }, { onConflict: 'key' });
    setBusy(false);
    setMessage(error ? 'No se pudo guardar: ' + error.message : 'Cambios guardados. Actualiza la página para verlos.');
  }

  return <main className="min-h-[75vh] bg-[#F9F5EE] px-4 py-12">
    <div className="max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold text-[#5C4033] mb-3">Editor de textos GETS</h1>
      <p className="text-[#755E51] mb-8">Inicia sesión aquí para activar la edición directamente sobre la página.</p>
      {!session ? <form onSubmit={authenticate} className="bg-white border border-[#E7D9C8] rounded-2xl p-6 space-y-4">
        <h2 className="font-semibold text-[#5C4033]">{mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta de administración'}</h2>
        <input className="w-full border rounded-lg p-3" type="email" autoComplete="email" required placeholder="Correo electrónico" value={email} onChange={e => setEmail(e.target.value)} />
        <input className="w-full border rounded-lg p-3" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required placeholder="Contraseña" value={password} onChange={e => setPassword(e.target.value)} />
        <button className="rounded-lg bg-[#8B4513] px-5 py-3 text-white disabled:opacity-50" disabled={busy} type="submit">{mode === 'login' ? 'Entrar' : 'Registrarme'}</button>
        <button type="button" className="block text-[#8B4513] underline" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'Crear mi cuenta' : 'Ya tengo una cuenta'}</button>
      </form> : !allowed ? <div className="bg-white rounded-xl p-6"><p>Esta cuenta no tiene permisos de administración.</p><button className="underline text-[#8B4513] mt-4" onClick={() => getsEditorDb.auth.signOut()}>Cerrar sesión</button></div> : <>
        <a href="/nosotros" className="inline-block mb-5 rounded-lg bg-[#8B4513] px-4 py-2 text-white">Ir a la página y editar directamente</a><div className="flex justify-between items-center mb-6 text-sm text-[#755E51]"><span>{session.user.email}</span><button className="underline text-[#8B4513]" onClick={() => getsEditorDb.auth.signOut()}>Cerrar sesión</button></div>
        <div className="space-y-5">{EDITABLE_CONTENT.map(item => <section key={item.key} className="bg-white border border-[#E7D9C8] rounded-xl p-5">
          <p className="mb-3 block font-semibold text-[#5C4033]">{item.label}</p>
          <FormatTextField compact label={item.label} value={parseTextBody(values[item.key] ?? item.defaultText).text}
            onChange={text => setValues(v => ({ ...v, [item.key]: JSON.stringify({ ...parseTextBody(v[item.key] ?? item.defaultText), text }) }))} />
          <button type="button" disabled={busy} onClick={() => save(item.key)} className="mt-3 rounded-lg bg-[#8B4513] px-4 py-2 text-white disabled:opacity-50">Guardar cambios</button>
        </section>)}</div>
      </>}
      {message && <p role="status" className="mt-5 rounded-xl bg-white border border-[#E7D9C8] p-4 text-[#5C4033]">{message}</p>}
    </div>
  </main>;
}

const REFLECTION_FIELDS = [
  { key: 'home.reflection.label', label: 'Encabezado', fallback: 'Reflexión teresiana' },
  { key: 'home.reflection.intro', label: 'Primera parte de la frase', fallback: 'La libertad se parece al vuelo: requiere ' },
  { key: 'home.reflection.emphasis', label: 'Parte en cursiva y color café', fallback: 'confianza, desapego, mirada alta y ligereza de alma.' },
  { key: 'home.reflection.source', label: 'Texto inferior', fallback: 'Oraciones teresianas · Espiritualidad teresiana' },
] as const;
export function EditableReflection() {
  const authorized = useGetsAdmin();
  const [values, setValues] = useState<string[]>(REFLECTION_FIELDS.map(x => x.fallback));
  const [draft, setDraft] = useState<string[]>(REFLECTION_FIELDS.map(x => x.fallback));
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [quoteColor, setQuoteColor] = useState<string | null>(null);
  const [draftQuoteColor, setDraftQuoteColor] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void getsEditorDb.from('gets_content').select('body').eq('key', 'home.reflection.quoteColor').maybeSingle().then(({ data }) => {
      if (!active || !data?.body) return;
      try { const parsed = JSON.parse(data.body); if (validColor(parsed.color)) setQuoteColor(parsed.color); } catch { /* retain original */ }
    });
    void Promise.all(REFLECTION_FIELDS.map(async (field) => {
      const { data } = await getsEditorDb.from('gets_content').select('body').eq('key', field.key).maybeSingle();
      if (!data?.body) return field.fallback;
      try { const obj = JSON.parse(data.body); if (typeof obj?.text === 'string') return obj.text; } catch { /* legacy plain text */ }
      return data.body;
    })).then(result => { if (active) { setValues(result); setDraft(result); } });
    return () => { active = false; };
  }, []);
  async function save() {
    setSaving(true); setError('');
    const { data: { user } } = await getsEditorDb.auth.getUser();
    if (!user) { setError('Vuelve a iniciar sesión.'); setSaving(false); return; }
    const rows = REFLECTION_FIELDS.map((field, index) => ({
      key: field.key, body: JSON.stringify({ text: draft[index], size: null }),
      updated_at: new Date().toISOString(), updated_by: user.id,
    }));
    rows.push({ key: 'home.reflection.quoteColor', body: JSON.stringify({ color: draftQuoteColor }), updated_at: new Date().toISOString(), updated_by: user.id });
    const { error: err } = await getsEditorDb.from('gets_content').upsert(rows, { onConflict: 'key' });
    setSaving(false);
    if (err) { setError('No se pudieron guardar los cambios.'); return; }
    setValues([...draft]); setQuoteColor(draftQuoteColor); setEditing(false);
  }
  return <>
    <div className="mx-auto mb-7 flex items-center justify-center gap-4">
      <span className="h-px w-12 bg-[#C69B52]" />
      <span className="text-xs font-bold uppercase tracking-[0.24em] text-[#986125]">{renderFormatted(values[0])}</span>
      <span className="h-px w-12 bg-[#C69B52]" />
    </div>
    <div className="mb-1 text-6xl leading-none text-[#C69B52]" style={{ fontFamily: 'Georgia, serif' }} aria-hidden="true">“</div>
    <blockquote className="mx-auto max-w-2xl text-[1.7rem] leading-[1.4] text-[#583C2E] sm:text-4xl md:text-[2.7rem]" style={{ fontFamily: 'Georgia, serif', ...(quoteColor ? { color: quoteColor } : {}) }}>
      {renderFormatted(values[1])}<em className={quoteColor ? "font-medium" : "font-medium text-[#944B1D]"}>{renderFormatted(values[2])}</em>
    </blockquote>
    <div className="mx-auto mt-9 h-px w-20 bg-[#C69B52]" aria-hidden="true" />
    <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-[#8A674D] sm:text-sm">{renderFormatted(values[3])}</p>
    {authorized && <button type="button" onClick={() => { setDraft([...values]); setDraftQuoteColor(quoteColor); setEditing(true); }} className="mt-5 rounded-lg border border-[#C5A37E] bg-[#FFF8ED] px-5 py-2 font-semibold text-[#8B4513]">✎ Editar reflexión completa</button>}
    {authorized && editing && <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 text-left font-sans" role="dialog" aria-modal="true" aria-label="Editar reflexión completa">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl md:p-8">
        <h2 className="mb-2 text-2xl font-bold text-[#5C4033]">Editar reflexión completa</h2>
        <p className="mb-5 text-sm text-[#755E51]">Cambia lo que necesites. La parte en cursiva conservará su estilo automáticamente.</p>
        {REFLECTION_FIELDS.map((field, index) => <div key={field.key} className="mb-4">
          <p className="mb-2 font-semibold text-[#5C4033]">{field.label}</p>
          <FormatTextField compact label={field.label} value={draft[index]} onChange={value => setDraft(v => v.map((x, i) => i === index ? value : x))} />
        </div>)}
        <ColorChooser value={draftQuoteColor} onChange={setDraftQuoteColor} />
        {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={saving} onClick={() => void save()} className="rounded-xl bg-[#8B4513] px-6 py-3 font-semibold text-white">{saving ? 'Guardando…' : 'Guardar cambios'}</button>
          <button type="button" onClick={() => setEditing(false)} className="rounded-xl border px-6 py-3 text-[#5C4033]">Cancelar</button>
        </div>
      </div>
    </div>}
  </>;
}
