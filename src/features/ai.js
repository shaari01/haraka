// «لقطة ذكية» (الرسالة 4، البندان 4.3 و5): مفاتيح API يدخلها المستخدم في الإعدادات وتُحفظ على هذا الجهاز فقط (IndexedDB)،
// ويمكن تشفيرها بعبارة مرور (AES-GCM، والمفتاح مشتق بـ PBKDF2). لا مفاتيح في الكود ولا في المستودع.
// البداية: العنصر المختار. النهاية: صورة أو وصف قصير. النموذج اللغوي يعيد خطة حركة JSON تتحول إلى حركات ومفاتيح قابلة للتعديل.
// واختياريًا: فيديو Veo من الإطار الأول إلى الأخير يُستورد طبقةَ فيديو.
import { h, btn, toast, modal, promptBox, pickFiles, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { tabTools } from '../ui/mobile.js';
import { animsEnd } from '../core/pptanim.js';
import { getAsset, evalLayer } from '../core/project.js';
import { renderFrame } from '../core/renderer.js';
import { addAnim } from './ppt.js';
import { setKey } from '../core/keyframes.js';
import { planPrompt, sanitizePlan } from '../core/aiplan.js';
export { planPrompt, sanitizePlan };

export const PROVIDERS = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'openai', label: 'OpenAI' }
];

// ——— التخزين على الجهاز ———
const DB = 'laqta-ai';
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('keys'); r.result.createObjectStore('log', { autoIncrement: true }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
}
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derive(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

let cache = null; // {provider: {enc, ...}}
const unlocked = new Map(); // مفاتيح فُك تشفيرها في هذه الجلسة فقط (في الذاكرة)
export async function loadKeys() {
  try { const all = {}; const d = await db(); await new Promise((res) => { const t = d.transaction('keys'); const c = t.objectStore('keys').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { all[cur.key] = cur.value; cur.continue(); } else res(); }; c.onerror = () => res(); }); cache = all; }
  catch { cache = {}; }
  return cache;
}
export const hasKey = (p) => !!cache?.[p];
export const hasAnyKey = () => !!cache && Object.keys(cache).length > 0;

export async function saveKey(provider, value, pass) {
  let rec;
  if (pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await derive(pass, salt);
    rec = { enc: true, salt: b64(salt), iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(value))), added: Date.now() };
  } else rec = { enc: false, data: value, added: Date.now() };
  await tx('keys', 'readwrite', (s) => s.put(rec, provider));
  unlocked.delete(provider);
  await loadKeys();
}
export async function deleteKey(provider) { await tx('keys', 'readwrite', (s) => s.delete(provider)); unlocked.delete(provider); await loadKeys(); }

async function getKey(provider) {
  await (cache ? null : loadKeys());
  const rec = cache[provider];
  if (!rec) return null;
  if (!rec.enc) return rec.data;
  if (unlocked.has(provider)) return unlocked.get(provider);
  const pass = await promptBox('عبارة المرور', '', provider);
  if (!pass) return null;
  try {
    const k = await derive(pass, unb64(rec.salt));
    const v = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.iv) }, k, unb64(rec.data)));
    unlocked.set(provider, v);
    return v;
  } catch { toast('عبارة خاطئة', 'error'); return null; }
}

// ——— سجل التوليد ———
async function log(entry) { try { await tx('log', 'readwrite', (s) => s.add({ at: Date.now(), ...entry })); } catch {} }
async function readLog() {
  try {
    const d = await db();
    return await new Promise((res) => { const out = []; const c = d.transaction('log').objectStore('log').openCursor(null, 'prev'); c.onsuccess = () => { const cur = c.result; if (cur && out.length < 50) { out.push(cur.value); cur.continue(); } else res(out); }; c.onerror = () => res(out); });
  } catch { return []; }
}
async function clearLog() { await tx('log', 'readwrite', (s) => s.clear()); }

// ——— قسم الإعدادات ———
export function aiSettingsSection() {
  const box = h('div.ai-settings', { 'data-testid': 'ai-settings' });
  const draw = async () => {
    await loadKeys();
    clear(box);
    box.append(h('p.field-label', { html: icon('apiKey', 16) + ' API' }));
    for (const p of PROVIDERS) {
      const rec = cache[p.id];
      const status = h('span.ai-status' + (rec ? '.ok' : ''), { 'data-testid': 'ai-status-' + p.id }, rec ? (rec.enc ? '🔒' : '✓') : '—');
      const row = h('div.ai-row', h('strong', p.label), status, h('span.grow'));
      if (rec) row.append(btn('trash', 'حذف', async () => { await deleteKey(p.id); draw(); }, { iconOnly: true, size: 18, testid: 'ai-del-' + p.id }));
      else {
        const inp = h('input.text', { type: 'password', autocomplete: 'off', 'aria-label': p.label, placeholder: 'API key', 'data-testid': 'ai-key-' + p.id, dir: 'ltr' });
        const lock = h('input', { type: 'checkbox', 'aria-label': 'تشفير', 'data-testid': 'ai-enc-' + p.id });
        row.append(inp, h('label.ai-lock', { title: 'تشفير' }, lock, h('span', { html: icon('lock', 14) })),
          btn('check', 'حفظ', async () => {
            const v = inp.value.trim(); if (!v) return;
            let pass = null;
            if (lock.checked) { pass = await promptBox('عبارة المرور', ''); if (!pass) return; }
            await saveKey(p.id, v, pass); inp.value = ''; draw(); toast('✓');
          }, { iconOnly: true, size: 18, testid: 'ai-save-' + p.id }));
      }
      box.append(row);
    }
    // سجل التوليد
    const logs = await readLog();
    const lg = h('details.ai-log', { 'data-testid': 'ai-log' }, h('summary', { html: icon('list', 14) + ' ' + logs.length }));
    for (const e of logs) lg.append(h('div.ai-log-row', `${new Date(e.at).toLocaleString('ar')} · ${e.provider} · ${e.kind} · ${e.ok ? '✓' : '✕'} · ${(e.prompt || '').slice(0, 40)}`));
    if (logs.length) lg.append(btn('trash', 'مسح', async () => { await clearLog(); draw(); }, { iconOnly: true, size: 16 }));
    box.append(lg);
  };
  draw();
  return box;
}

// ——— خطة الحركة (المنطق الصافي في core/aiplan.js) ———
export function applyPlan(ed, layerId, plan) {
  const p = ed.project, l = ed.layerById(layerId);
  if (!l) return;
  p.anims = (p.anims || []).filter((a) => a.layerId !== layerId);
  for (const k of Object.keys(l.tracks)) if (plan.keys.some((x) => x.prop === k)) delete l.tracks[k];
  for (const a of plan.anims) addAnim(ed, layerId, a.kind, a.effect, { dur: a.dur, delay: a.delay, start: a.start, ...(a.dir ? { dir: a.dir } : {}) });
  for (const k of plan.keys) { l.tracks[k.prop] ||= []; setKey(l.tracks[k.prop], k.t, k.v); const key = l.tracks[k.prop].find((x) => Math.abs(x.t - k.t) < 1e-6); if (key) key.ease = k.ease; }
  p.duration = Math.max(p.duration, plan.duration, animsEnd(p));
  ed.setTime(0, { snap: false });
}

function parseJson(text) {
  const m = /\{[\s\S]*\}/.exec(text || '');
  if (!m) throw new Error('لا JSON');
  return JSON.parse(m[0]);
}

async function callGemini(key, prompt, images) {
  const parts = [{ text: prompt }, ...images.map((d) => ({ inline_data: { mime_type: 'image/png', data: d } }))];
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } })
  });
  if (!r.ok) throw new Error('Gemini ' + r.status);
  const j = await r.json();
  return j.candidates?.[0]?.content?.parts?.map((x) => x.text || '').join('') || '';
}
async function callOpenAI(key, prompt, images) {
  const content = [{ type: 'text', text: prompt }, ...images.map((d) => ({ type: 'image_url', image_url: { url: 'data:image/png;base64,' + d } }))];
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify({ model: 'gpt-4o-mini', response_format: { type: 'json_object' }, messages: [{ role: 'user', content }] })
  });
  if (!r.ok) throw new Error('OpenAI ' + r.status);
  const j = await r.json();
  return j.choices?.[0]?.message?.content || '';
}

/** صورة العنصر وحده (base64 بلا البادئة) */
function elementPng(ed, layer, max = 384) {
  const p = ed.project, a = getAsset(p, layer.assetId);
  const w = a?.width || 100, hh = a?.height || 100, k = Math.min(1, max / Math.max(w, hh));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k));
  const s = evalLayer(layer, 0);
  // نرسم الطبقة في مربعها دون تحويلها
  const proj = { ...p, width: w, height: hh, background: null, anims: [], layers: [{ ...layer, parentId: null, props: { ...layer.props, x: w * layer.anchorX, y: hh * layer.anchorY, scale: 1, rotation: 0, scaleX: Math.sign(s.scaleX || 1), scaleY: Math.sign(s.scaleY || 1), opacity: 1 }, tracks: {} }] };
  renderFrame(c.getContext('2d'), proj, 0, { cache: ed.cache, transparent: true });
  return c.toDataURL('image/png').split(',')[1];
}
const fileB64 = (f) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(f); });
async function pngOf(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 512 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png').split(',')[1];
}

export async function smartPlan(ed, desc, endFile) {
  const l = ed.layer;
  if (!l) return toast('اختر طبقة');
  const provider = hasKey('gemini') ? 'gemini' : hasKey('openai') ? 'openai' : null;
  if (!provider) return toast('أضف مفتاح API من الإعدادات', 'error');
  const key = await getKey(provider);
  if (!key) return;
  const asset = getAsset(ed.project, l.assetId);
  const prompt = planPrompt(ed.project, l, asset, desc);
  const images = [elementPng(ed, l)];
  if (endFile) images.push(await pngOf(endFile));
  toast('✨ …', 'info', 6000);
  try {
    const text = provider === 'gemini' ? await callGemini(key, prompt, images) : await callOpenAI(key, prompt, images);
    const plan = sanitizePlan(parseJson(text));
    await log({ provider, kind: 'plan', prompt: desc, ok: true, anims: plan.anims.length, keys: plan.keys.length });
    if (!plan.anims.length && !plan.keys.length) return toast('خطة فارغة', 'error');
    const id = l.id;
    ed.tryChange('✨', (E) => applyPlan(E, id, plan), { group: 'smart' });
  } catch (e) {
    await log({ provider, kind: 'plan', prompt: desc, ok: false, error: String(e.message || e) });
    toast(e.message || 'تعذر', 'error');
  }
}

/** Veo: من الإطار الأول (العنصر) إلى الأخير (صورة النهاية إن وُجدت)، ويُستورد طبقة فيديو */
export async function smartVideo(ed, desc, endFile) {
  const l = ed.layer;
  if (!l) return toast('اختر طبقة');
  if (!hasKey('gemini')) return toast('Veo يحتاج مفتاح Gemini', 'error');
  const key = await getKey('gemini');
  if (!key) return;
  const inst = { prompt: desc || 'smooth motion', image: { bytesBase64Encoded: elementPng(ed, l, 1024), mimeType: 'image/png' } };
  if (endFile) inst.lastFrame = { bytesBase64Encoded: await fileB64(endFile), mimeType: endFile.type || 'image/png' };
  const base = 'https://generativelanguage.googleapis.com/v1beta/';
  const H = { 'Content-Type': 'application/json', 'x-goog-api-key': key };
  toast('Veo …', 'info', 8000);
  try {
    const r = await fetch(base + 'models/veo-3.1-generate-preview:predictLongRunning', { method: 'POST', headers: H, body: JSON.stringify({ instances: [inst], parameters: { aspectRatio: ed.project.width >= ed.project.height ? '16:9' : '9:16' } }) });
    if (!r.ok) throw new Error('Veo ' + r.status);
    let op = await r.json();
    for (let i = 0; i < 60 && !op.done; i++) { await new Promise((res) => setTimeout(res, 10000)); op = await (await fetch(base + op.name, { headers: H })).json(); }
    const uri = op.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
    if (!uri) throw new Error('Veo: لا فيديو');
    const blob = await (await fetch(uri, { headers: { 'x-goog-api-key': key } })).blob();
    await log({ provider: 'gemini', kind: 'veo', prompt: desc, ok: true });
    await ed.editor.library.importFiles([new File([blob], 'veo.mp4', { type: 'video/mp4' })]);
  } catch (e) {
    await log({ provider: 'gemini', kind: 'veo', prompt: desc, ok: false, error: String(e.message || e) });
    toast(e.message || 'تعذر', 'error');
  }
}

/** نافذة «لقطة ذكية»: وصف النهاية أو صورتها، ثم خطة أو فيديو */
export function smartDialog(ed) {
  let endFile = null;
  const desc = h('textarea.text', { rows: 2, 'aria-label': 'النهاية', placeholder: 'النهاية…', 'data-testid': 'ai-desc' });
  const pic = h('button.btn.icon-only', { type: 'button', title: 'صورة', 'aria-label': 'صورة', 'data-testid': 'ai-end-image', html: icon('image', 20),
    onclick: async () => { const [f] = await pickFiles('image/*', false); if (f) { endFile = f; pic.classList.add('on'); } } });
  modal('✨', h('div.ai-smart', desc, pic), [
    { label: 'خطة', icon: 'ai', primary: true, testid: 'ai-plan', onClick: (close) => { close(); smartPlan(ed, desc.value.trim(), endFile); } },
    ...(hasKey('gemini') ? [{ label: 'Veo', icon: 'video', testid: 'ai-veo', onClick: (close) => { close(); smartVideo(ed, desc.value.trim(), endFile); } }] : [])
  ]).el.dataset.testid = 'ai-dialog';
}

// ✨ يظهر فقط حين يكون مفيدًا: مفتاح محفوظ وعنصر مختار
const smartTool = (tab) => ({ tab, id: 'smart', icon: 'ai', label: 'ذكية', when: (sh) => hasAnyKey() && !!sh.ed.layer, run: (sh) => smartDialog(sh.ed) });
tabTools.push(smartTool('presets'), smartTool('magic'));
loadKeys();
