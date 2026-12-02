// ملف المشروع (.haraka): ملف ZIP فيه project.json وكل ملفات العناصر، لفتحه على جهاز آخر أو حفظه باسم
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import { getBlob, putBlob, saveProject } from './db.js';
import { uid } from '../core/math.js';

/** كل مفاتيح الملفات المستعملة في المشروع (العناصر وإطارات الرسم) */
export function blobKeys(p) {
  const out = new Set();
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(walk);
    for (const [k, v] of Object.entries(o)) { if (k === 'blobKey' && typeof v === 'string') out.add(v); else walk(v); }
  };
  walk(p.assets); walk(p.layers);
  return [...out];
}

export async function exportProjectFile(p) {
  const files = { 'project.json': strToU8(JSON.stringify({ format: 'haraka-project', version: 1, project: p })) };
  const types = {};
  for (const k of blobKeys(p)) {
    const b = await getBlob(k);
    if (!b) continue;
    files['blobs/' + k] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
    types[k] = b.type || '';
  }
  files['types.json'] = strToU8(JSON.stringify(types));
  return new Blob([zipSync(files)], { type: 'application/zip' });
}

export async function importProjectFile(file) {
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const meta = files['project.json'] && JSON.parse(strFromU8(files['project.json']));
  if (meta?.format !== 'haraka-project') throw new Error('هذا ليس ملف مشروع من «لقطة»');
  const types = files['types.json'] ? JSON.parse(strFromU8(files['types.json'])) : {};
  for (const [path, data] of Object.entries(files)) {
    if (!path.startsWith('blobs/')) continue;
    const k = path.slice(6);
    await putBlob(k, new Blob([data], { type: types[k] || '' }));
  }
  const p = meta.project;
  p.id = uid('prj');
  p.updated = Date.now();
  await saveProject(p);
  return p;
}
