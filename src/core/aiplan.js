// خطة الحركة من نموذج لغوي: نص الطلب، والتحقق من الرد (لا يعتمد على المتصفح)
import { EFFECTS, KINDS } from './pptanim.js';
import { PROPS, evalLayer } from './project.js';

const ANIM_PROPS = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotation', 'opacity', 'skewX', 'blur', 'brightness', 'rotX', 'rotY', 'wrap', 'spin', 'ripple', 'twirl', 'bulge', 'dissolve', 'morph'];

export function planPrompt(project, layer, asset, desc) {
  const s = evalLayer(layer, 0);
  const effects = Object.fromEntries(Object.entries(EFFECTS).map(([k, list]) => [k, list.filter((e) => e.id !== 'custom').map((e) => e.id + (e.dirs ? `(dir:${e.dirs.map((d) => d[0]).join('|')})` : ''))]));
  const props = Object.fromEntries(ANIM_PROPS.map((k) => [k, { min: PROPS[k].min ?? null, max: PROPS[k].max ?? null, def: PROPS[k].def }]));
  return `You plan 2D/2.5D motion for one element in an animation app. Reply with JSON only, no prose.
Canvas ${project.width}x${project.height}px, origin top-left. Element box ${asset?.width || 100}x${asset?.height || 100}px, now at x=${Math.round(s.x)}, y=${Math.round(s.y)}, scale=${s.scale}, rotation=${s.rotation}.
Start state: the element as it is now (image attached when available). End state: ${desc || 'the attached end image'}.
Schema: {"duration": seconds (<=20), "anims": [{"kind": one of ${Object.keys(KINDS).join('|')}, "effect": id, "dur": s, "delay": s, "start": "after"|"with", "dir": optional}], "keys": [{"prop": name, "t": seconds, "v": number, "ease": "linear"|"easeIn"|"easeOut"|"easeInOut"}]}
Preset effect ids by kind: ${JSON.stringify(effects)}
Animatable props (scale/opacity are factors, rotations in degrees, x/y in canvas px; wrap/dissolve/morph 0..1, rotX/rotY degrees for 3D): ${JSON.stringify(props)}
Use keys for precise paths and presets for flourishes. Keep it under 12 anims and 40 keys.`;
}

/** يتحقق من الخطة ويحذف ما لا يعرفه البرنامج */
export function sanitizePlan(plan) {
  const out = { duration: Math.max(0.5, Math.min(20, +plan?.duration || 3)), anims: [], keys: [] };
  for (const a of (plan?.anims || []).slice(0, 12)) {
    if (!EFFECTS[a?.kind]?.some((e) => e.id === a.effect && e.id !== 'custom')) continue;
    if (a.kind === 'shatter' && a.effect === 'morph') continue; // يحتاج هدفًا
    out.anims.push({ kind: a.kind, effect: a.effect, dur: Math.max(0.05, Math.min(10, +a.dur || 0.6)), delay: Math.max(0, Math.min(10, +a.delay || 0)), start: a.start === 'with' ? 'with' : 'after', dir: typeof a.dir === 'string' ? a.dir : undefined });
  }
  for (const k of (plan?.keys || []).slice(0, 40)) {
    if (!ANIM_PROPS.includes(k?.prop) || !isFinite(+k.t) || !isFinite(+k.v)) continue;
    const d = PROPS[k.prop];
    let v = +k.v;
    if (d.min != null) v = Math.max(d.min, v);
    if (d.max != null) v = Math.min(d.max, v);
    out.keys.push({ prop: k.prop, t: Math.max(0, Math.min(out.duration, +k.t)), v, ease: ['linear', 'easeIn', 'easeOut', 'easeInOut'].includes(k.ease) ? k.ease : 'easeInOut' });
  }
  return out;
}

