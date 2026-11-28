// «استيراد من برامجي»: يقرأ ما أرسلته برامج المجموعة الأخرى (نفس النطاق) إلى صندوق الوارد المشترك في IndexedDB
import { h, btn, clear, toast, modal } from './dom.js';

const PROGRAMS = { haraka: 'حركة', midad: 'كلمة', suwar: 'لوحة', mashhad: 'مشهد', sada: 'نغمة', lawha: 'لوحة' };

export function listInbox() {
  return new Promise((resolve) => {
    let req;
    try { req = indexedDB.open('shared-media-inbox', 1); } catch { return resolve([]); }
    req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' }); };
    req.onerror = () => resolve([]);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const all = db.transaction('items').objectStore('items').getAll();
        all.onsuccess = () => { db.close(); resolve((all.result || []).filter((x) => x?.blob).sort((a, b) => (b.created || 0) - (a.created || 0))); };
        all.onerror = () => { db.close(); resolve([]); };
      } catch { db.close(); resolve([]); }
    };
  });
}

function removeItem(id) {
  return new Promise((resolve) => {
    const req = indexedDB.open('shared-media-inbox', 1);
    req.onsuccess = () => { const db = req.result; const tx = db.transaction('items', 'readwrite'); tx.objectStore('items').delete(id); tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => { db.close(); resolve(); }; };
    req.onerror = () => resolve();
  });
}

const extOf = (mime) => ({ 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/svg+xml': '.svg', 'video/webm': '.webm', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/ogg': '.ogg', 'audio/webm': '.webm', 'application/json': '.json' }[mime] || '');

export async function openImportMine(editor) {
  const body = h('div.mine', { 'data-testid': 'import-mine' });
  const m = modal('استيراد من برامجي', body, [], { wide: true });
  const render = async () => {
    clear(body);
    const items = await listInbox();
    if (!items.length) {
      body.append(h('p.muted', 'لا شيء في صندوق الوارد بعد. من برنامج آخر في المجموعة (كلمة، لوحة، مشهد، نغمة) اختر «إرسال إلى برامجي» فيظهر هنا.'));
      return;
    }
    body.append(h('p.muted', 'ما أرسلته برامجك الأخرى على هذا الجهاز. اضغط «إضافة» لوضعه في المكتبة.'));
    for (const it of items) {
      const url = URL.createObjectURL(it.blob);
      const kind = (it.mime || it.blob.type || '').split('/')[0];
      const prev = kind === 'image' ? h('img.mine-th', { src: url, alt: '' }) : kind === 'video' ? h('video.mine-th', { src: url, muted: true }) : h('div.mine-th.mine-audio', '♪');
      body.append(h('div.mine-row', { 'data-testid': 'mine-item' }, prev,
        h('div.mine-info', h('strong', it.name || 'بلا اسم'), h('small.muted', `من ${PROGRAMS[it.from] || it.from || 'برنامج'} · ${new Date(it.created || Date.now()).toLocaleString('ar')}`)),
        btn('plus', 'إضافة', async () => {
          const name = (it.name || 'ملف').replace(/[\\/:*?"<>|]+/g, '-');
          const type = it.mime || it.blob.type;
          const file = new File([it.blob], /\.\w+$/.test(name) ? name : name + extOf(type), { type });
          m.close();
          await editor.library.importFiles([file]);
        }, { cls: 'primary', testid: 'mine-add' }),
        btn('trash', 'حذف من الصندوق', async () => { await removeItem(it.id); URL.revokeObjectURL(url); render(); toast('حُذف من صندوق الوارد'); }, { iconOnly: true, testid: 'mine-del' })));
    }
  };
  render();
}
