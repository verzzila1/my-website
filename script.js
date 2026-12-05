/**
 * VerzzilaVault — Mod & ADB Release Portal Logic
 */

const STORAGE_KEY = 'verzzilavault_items_v1';

const DEFAULT_RELEASES = [
  {
    id: 'hitbox-fabric',
    title: 'Hitbox',
    slug: 'hitbox',
    platform: 'fabric',
    category: 'Client',
    version: '1.0.0',
    mcVersions: ['1.20.4', '1.21', '1.21.1', '1.21.4'],
    fileName: 'hitbox-template-1.0.0.jar',
    fileSize: '18.4 KB',
    downloads: 1420,
    updatedAt: 'Dec 2026',
    entrypoint: 'com.hitboxes.Hitbox',
    clientEntrypoint: 'com.hitboxes.client.HitboxClient',
    summary:
      'Lightweight Fabric client utility that hooks directly into entity bounding-box rendering via Mixin injection for real-time hitbox inspection and visual clarity.',
    mixins: [
      'com.hitboxes.client.mixin.EntityHitboxMixin',
      'com.hitboxes.mixin.ExampleMixin'
    ],
    changelog: [
      'Initial 1.0.0 Fabric release with EntityHitboxMixin integration',
      'Zero-overhead client rendering pipeline with clean mixin config',
      'Compatible with Fabric Loader 0.15+ and Fabric API'
    ]
  },
  {
    id: 'account-manager-fabric',
    title: 'Account Manager',
    slug: 'account-manager',
    platform: 'fabric',
    category: 'Utility',
    version: '1.0.0',
    mcVersions: ['1.20.4', '1.21', '1.21.1', '1.21.4'],
    fileName: 'account-manager-1.0.0.jar',
    fileSize: '31.2 KB',
    downloads: 2185,
    updatedAt: 'Dec 2026',
    entrypoint: 'com.account.manager.AccountManager',
    clientEntrypoint: 'com.account.manager.client.AccountManagerClient',
    summary:
      'In-game session and offline account switcher accessible directly from the Minecraft Options screen, complete with persistent JSON config storage.',
    mixins: [
      'com.account.manager.client.mixin.MinecraftClientAccessor',
      'com.account.manager.client.mixin.MinecraftClientMixin',
      'com.account.manager.client.mixin.OptionsScreenMixin',
      'com.account.manager.mixin.ExampleMixin'
    ],
    changelog: [
      'Added AccountManagerScreen accessible straight from OptionsScreenMixin',
      'Implemented OfflineSessionManager & MinecraftClientAccessor session swapping',
      'Persistent profile storage via AccountConfig'
    ]
  },
  {
    id: 'gtag-quest-adb',
    title: 'Gorilla Tag Quest ADB Tweaks',
    slug: 'gtag-adb-tweaks',
    platform: 'vr',
    category: 'Oculus / Quest VR',
    version: '1.0.0',
    mcVersions: ['Quest 1', 'Quest 2', 'Quest 3', 'Quest 3S'],
    fileName: 'adbs for gtag.txt',
    fileSize: '184 B',
    downloads: 3890,
    updatedAt: 'Dec 2026',
    summary:
      'Standalone Meta Quest ADB debug.oculus system property commands tuned for Gorilla Tag frame pacing, kickoff headroom, and custom refresh rate behavior.',
    commands: [
      {
        cmd: 'adb shell setprop debug.oculus.extraKickoffHeadroom 1.20',
        prop: 'debug.oculus.extraKickoffHeadroom',
        val: '1.20',
        desc: 'Increases compositor extra kickoff headroom budget to reduce frame drops during rapid movement.'
      },
      {
        cmd: 'adb shell setprop debug.oculus.vsyncEmu 1',
        prop: 'debug.oculus.vsyncEmu',
        val: '1',
        desc: 'Enables VSync emulation timing in the Oculus runtime compositor.'
      },
      {
        cmd: 'adb shell setprop debug.oculus.refreshRate 23',
        prop: 'debug.oculus.refreshRate',
        val: '23',
        desc: 'Overrides the runtime refresh rate property target.'
      },
      {
        cmd: 'adb shell setprop debug.oculus.swapInterval 0',
        prop: 'debug.oculus.swapInterval',
        val: '0',
        desc: 'Sets buffer swap interval to 0 to minimize presentation wait latency.'
      }
    ],
    rawText: [
      'adb shell setprop debug.oculus.extraKickoffHeadroom 1.20',
      'adb shell setprop debug.oculus.vsyncEmu 1',
      'adb shell setprop debug.oculus.refreshRate 23',
      'adb shell setprop debug.oculus.swapInterval 0'
    ].join('\n\n')
  }
];

let releases = loadReleases();
let activeFilter = 'all';
let searchQuery = '';
let pendingUploadFileData = null;

function loadReleases() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {
    console.warn('Could not read localStorage:', e);
  }
  return structuredClone(DEFAULT_RELEASES);
}

function saveReleases() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(releases));
  } catch (e) {
    console.warn('Could not save to localStorage:', e);
  }
}

/* Minimal valid ZIP/JAR generator (CRC32 + Store method) so downloaded .jar files are valid archives */
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildJarBlob(item) {
  const encoder = new TextEncoder();
  const manifest = [
    'Manifest-Version: 1.0',
    'Built-By: VerzzilaVault Portal',
    `Implementation-Title: ${item.title}`,
    `Implementation-Version: ${item.version}`,
    ''
  ].join('\r\n');

  const fabricJson = JSON.stringify(
    {
      schemaVersion: 1,
      id: item.slug,
      version: item.version,
      name: item.title,
      description: item.summary,
      authors: ['Verzzila'],
      environment: '*',
      entrypoints: {
        main: item.entrypoint ? [item.entrypoint] : [],
        client: item.clientEntrypoint ? [item.clientEntrypoint] : []
      },
      mixins: [`${item.slug}.mixins.json`],
      depends: {
        fabricloader: '>=0.15.0',
        minecraft: '~1.21'
      }
    },
    null,
    2
  );

  const files = [
    { name: 'META-INF/MANIFEST.MF', data: encoder.encode(manifest) },
    { name: 'fabric.mod.json', data: encoder.encode(fabricJson) }
  ];

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const checksum = crc32(file.data);
    const size = file.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, file.data);
    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], {
    type: 'application/java-archive'
  });
}

function triggerDownload(itemId) {
  const item = releases.find((r) => r.id === itemId);
  if (!item) return;

  let blob;
  if (item.uploadedBase64) {
    const byteChars = atob(item.uploadedBase64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNums[i] = byteChars.charCodeAt(i);
    }
    blob = new Blob([new Uint8Array(byteNums)], {
      type: item.platform === 'vr' ? 'text/plain;charset=utf-8' : 'application/java-archive'
    });
  } else if (item.platform === 'vr' || item.rawText) {
    blob = new Blob([item.rawText || ''], { type: 'text/plain;charset=utf-8' });
  } else {
    blob = buildJarBlob(item);
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = item.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  item.downloads += 1;
  saveReleases();
  renderAll();
  showToast(`Downloading ${item.fileName}`);
}

function copyText(text, label = 'Copied to clipboard') {
  navigator.clipboard.writeText(text).then(() => {
    showToast(label);
  });
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className =
    'flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#191d2b] border border-emerald-500/40 text-slate-100 text-xs font-medium shadow-2xl transition-all duration-200';
  el.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span>${escapeHtml(message)}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 220);
  }, 2400);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFilteredReleases() {
  return releases.filter((item) => {
    const matchesFilter =
      activeFilter === 'all' ||
      (activeFilter === 'fabric' && item.platform === 'fabric') ||
      (activeFilter === 'vr' && item.platform === 'vr') ||
      item.category.toLowerCase() === activeFilter.toLowerCase();

    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesFilter;

    const haystack = [
      item.title,
      item.summary,
      item.category,
      item.fileName,
      item.entrypoint || '',
      ...(item.mixins || []),
      ...(item.commands ? item.commands.map((c) => c.cmd) : [])
    ]
      .join(' ')
      .toLowerCase();

    return matchesFilter && haystack.includes(q);
  });
}

function renderStats() {
  const totalDownloads = releases.reduce((sum, r) => sum + (r.downloads || 0), 0);
  const modsEl = document.getElementById('stat-total-releases');
  const dlEl = document.getElementById('stat-total-downloads');
  if (modsEl) modsEl.textContent = releases.length;
  if (dlEl) dlEl.textContent = totalDownloads.toLocaleString();
}

function renderCardIcon(item) {
  if (item.platform === 'vr') {
    return `
      <div class="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h14a2 2 0 012 2v6a2 2 0 01-2 2h-3.382a1 1 0 01-.894-.553l-1.448-2.894a1 1 0 00-1.788 0l-1.448 2.894a1 1 0 01-.894.553H5a2 2 0 01-2-2V9z"/>
          <circle cx="8" cy="12" r="1.25" fill="currentColor"/>
          <circle cx="16" cy="12" r="1.25" fill="currentColor"/>
        </svg>
      </div>`;
  }
  if (item.slug.includes('hitbox')) {
    return `
      <div class="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
        <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"/>
        </svg>
      </div>`;
  }
  return `
    <div class="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
      <svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z"/>
      </svg>
    </div>`;
}

function renderCards() {
  const grid = document.getElementById('releases-grid');
  const emptyState = document.getElementById('empty-state');
  if (!grid) return;

  const filtered = getFilteredReleases();
  if (filtered.length === 0) {
    grid.innerHTML = '';
    if (emptyState) emptyState.classList.remove('hidden');
    return;
  }
  if (emptyState) emptyState.classList.add('hidden');

  grid.innerHTML = filtered
    .map((item) => {
      const isVr = item.platform === 'vr';
      const badgeClass = isVr
        ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25'
        : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25';

      const adbPreviewHtml =
        isVr && item.commands
          ? `
          <div class="mt-4 rounded-xl bg-[#0b0d13] border border-white/10 p-3 space-y-2">
            <div class="flex items-center justify-between text-[11px] text-slate-400">
              <span class="font-mono uppercase tracking-wider text-cyan-400">ADB Shell Commands</span>
              <button onclick="copyAllAdb('${item.id}')" class="text-cyan-400 hover:text-cyan-300 font-medium transition">
                Copy All
              </button>
            </div>
            <div class="space-y-1.5">
              ${item.commands
                .map(
                  (c, idx) => `
                <div class="flex items-center justify-between gap-2 bg-[#131620] px-2.5 py-1.5 rounded-lg border border-white/5 group">
                  <code class="text-[11px] text-slate-200 truncate">${escapeHtml(c.cmd)}</code>
                  <button onclick="copySingleAdb('${item.id}', ${idx})" class="shrink-0 text-[11px] px-2 py-0.5 rounded bg-white/5 hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 transition">
                    Copy
                  </button>
                </div>`
                )
                .join('')}
            </div>
          </div>`
          : '';

      const mixinChipsHtml =
        !isVr && item.mixins
          ? `
          <div class="mt-4 flex flex-wrap gap-1.5">
            ${item.mixins
              .slice(0, 2)
              .map(
                (m) =>
                  `<span class="font-mono text-[11px] px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-slate-300">${escapeHtml(
                    m.split('.').pop()
                  )}</span>`
              )
              .join('')}
            ${
              item.mixins.length > 2
                ? `<span class="font-mono text-[11px] px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-slate-400">+${
                    item.mixins.length - 2
                  } mixins</span>`
                : ''
            }
          </div>`
          : '';

      return `
      <article class="mod-card ${isVr ? 'mod-card-vr' : ''} rounded-2xl p-6 flex flex-col justify-between">
        <div>
          <div class="flex items-start justify-between gap-4">
            <div class="flex items-center gap-3.5">
              ${renderCardIcon(item)}
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <h3 class="text-lg font-bold text-white tracking-tight">${escapeHtml(item.title)}</h3>
                  <span class="font-mono text-[11px] px-2 py-0.5 rounded-full border ${badgeClass}">v${escapeHtml(
        item.version
      )}</span>
                </div>
                <p class="text-xs text-slate-400 mt-0.5">${escapeHtml(item.category)} • <span class="font-mono">${escapeHtml(
        item.fileName
      )}</span></p>
              </div>
            </div>
          </div>

          <p class="text-sm text-slate-300 leading-relaxed mt-4">${escapeHtml(item.summary)}</p>

          ${adbPreviewHtml}
          ${mixinChipsHtml}
        </div>

        <div class="mt-6 pt-4 border-t border-white/10">
          <div class="flex items-center justify-between text-xs text-slate-400 mb-3.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${item.mcVersions
                .slice(0, 3)
                .map(
                  (v) =>
                    `<span class="font-mono text-[11px] px-2 py-0.5 rounded bg-white/5 text-slate-300">${escapeHtml(
                      v
                    )}</span>`
                )
                .join('')}
            </div>
            <div class="flex items-center gap-3 font-mono text-[11px]">
              <span>${escapeHtml(item.fileSize)}</span>
              <span>↓ ${item.downloads.toLocaleString()}</span>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <button onclick="triggerDownload('${item.id}')" class="flex-1 ${
        isVr ? 'btn-vr' : 'btn-primary'
      } text-white font-semibold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 cursor-pointer">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
              </svg>
              <span>Download ${isVr ? '.TXT' : '.JAR'}</span>
            </button>
            <button onclick="openDetailsModal('${item.id}')" class="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 transition cursor-pointer">
              ${isVr ? 'Inspect Properties' : 'Inspect Mixins'}
            </button>
          </div>
        </div>
      </article>`;
    })
    .join('');
}

function copySingleAdb(itemId, cmdIdx) {
  const item = releases.find((r) => r.id === itemId);
  if (!item || !item.commands || !item.commands[cmdIdx]) return;
  copyText(item.commands[cmdIdx].cmd, `Copied: ${item.commands[cmdIdx].prop}`);
}

function copyAllAdb(itemId) {
  const item = releases.find((r) => r.id === itemId);
  if (!item) return;
  const text = item.rawText || (item.commands ? item.commands.map((c) => c.cmd).join('\n') : '');
  copyText(text, 'Copied all ADB commands');
}

function openDetailsModal(itemId) {
  const item = releases.find((r) => r.id === itemId);
  const modal = document.getElementById('details-modal');
  const body = document.getElementById('details-modal-body');
  if (!item || !modal || !body) return;

  const isVr = item.platform === 'vr';

  body.innerHTML = `
    <div class="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
      <div class="flex items-center gap-3.5">
        ${renderCardIcon(item)}
        <div>
          <h3 class="text-xl font-bold text-white">${escapeHtml(item.title)}</h3>
          <p class="text-xs text-slate-400 font-mono mt-0.5">${escapeHtml(item.fileName)} • v${escapeHtml(item.version)} • ${escapeHtml(item.fileSize)}</p>
        </div>
      </div>
      <button onclick="closeDetailsModal()" class="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition cursor-pointer">✕</button>
    </div>

    <div class="mt-4 space-y-5 text-sm">
      <p class="text-slate-300 leading-relaxed">${escapeHtml(item.summary)}</p>

      ${
        isVr && item.commands
          ? `
        <div>
          <div class="flex items-center justify-between mb-2">
            <h4 class="text-xs font-semibold uppercase tracking-wider text-cyan-400">Oculus System Properties Breakdown</h4>
            <button onclick="copyAllAdb('${item.id}')" class="text-xs text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer">Copy All Commands</button>
          </div>
          <div class="space-y-2.5">
            ${item.commands
              .map(
                (c, i) => `
              <div class="p-3 rounded-xl bg-[#0b0d13] border border-white/10">
                <div class="flex items-center justify-between gap-2">
                  <code class="text-xs text-cyan-300 font-semibold">${escapeHtml(c.cmd)}</code>
                  <button onclick="copySingleAdb('${item.id}', ${i})" class="text-[11px] px-2.5 py-1 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-slate-200 cursor-pointer">Copy</button>
                </div>
                <p class="text-xs text-slate-400 mt-1.5">${escapeHtml(c.desc)}</p>
              </div>`
              )
              .join('')}
          </div>
        </div>`
          : `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="p-3 rounded-xl bg-[#0b0d13] border border-white/10">
            <div class="text-[11px] uppercase tracking-wider text-slate-400">Main Entrypoint</div>
            <code class="text-xs text-emerald-400 mt-1 block break-all">${escapeHtml(item.entrypoint || 'N/A')}</code>
          </div>
          <div class="p-3 rounded-xl bg-[#0b0d13] border border-white/10">
            <div class="text-[11px] uppercase tracking-wider text-slate-400">Client Entrypoint</div>
            <code class="text-xs text-indigo-400 mt-1 block break-all">${escapeHtml(item.clientEntrypoint || 'N/A')}</code>
          </div>
        </div>

        <div>
          <h4 class="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Injected Mixin Classes</h4>
          <div class="space-y-1.5">
            ${(item.mixins || [])
              .map(
                (m) => `
              <div class="px-3 py-2 rounded-lg bg-[#0b0d13] border border-white/10 font-mono text-xs text-slate-200">
                ${escapeHtml(m)}
              </div>`
              )
              .join('')}
          </div>
        </div>`
      }

      ${
        item.changelog
          ? `
        <div>
          <h4 class="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Release Notes</h4>
          <ul class="list-disc list-inside space-y-1 text-xs text-slate-300">
            ${item.changelog.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
          </ul>
        </div>`
          : ''
      }
    </div>

    <div class="mt-6 pt-4 border-t border-white/10 flex justify-end gap-2.5">
      <button onclick="closeDetailsModal()" class="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-300 cursor-pointer">Close</button>
      <button onclick="triggerDownload('${item.id}')" class="${
    isVr ? 'btn-vr' : 'btn-primary'
  } px-5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer">Download ${escapeHtml(item.fileName)}</button>
    </div>
  `;

  modal.classList.remove('hidden');
}

function closeDetailsModal() {
  const modal = document.getElementById('details-modal');
  if (modal) modal.classList.add('hidden');
}

function openUploadModal() {
  const modal = document.getElementById('upload-modal');
  if (modal) modal.classList.remove('hidden');
}

function closeUploadModal() {
  const modal = document.getElementById('upload-modal');
  if (modal) modal.classList.add('hidden');
  pendingUploadFileData = null;
}

function handleFileSelection(file) {
  if (!file) return;
  const nameInput = document.getElementById('upload-title');
  const fileNameLabel = document.getElementById('upload-selected-file');
  const platformSelect = document.getElementById('upload-platform');

  const isText = /\.(txt|bat|sh)$/i.test(file.name);
  if (platformSelect) platformSelect.value = isText ? 'vr' : 'fabric';
  if (nameInput && !nameInput.value) {
    nameInput.value = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
  }
  if (fileNameLabel) {
    fileNameLabel.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const result = reader.result;
    const base64 = result.split(',')[1];
    pendingUploadFileData = {
      fileName: file.name,
      fileSize: file.size < 1024 ? `${file.size} B` : `${(file.size / 1024).toFixed(1)} KB`,
      base64,
      isText
    };
  };
  reader.readAsDataURL(file);
}

function handleUploadSubmit(event) {
  event.preventDefault();
  const title = document.getElementById('upload-title').value.trim();
  const version = document.getElementById('upload-version').value.trim() || '1.0.0';
  const platform = document.getElementById('upload-platform').value;
  const category = document.getElementById('upload-category').value.trim() || (platform === 'vr' ? 'Oculus / Quest VR' : 'Client');
  const summary = document.getElementById('upload-summary').value.trim() || 'Custom release published to VerzzilaVault.';
  const rawCommands = document.getElementById('upload-commands')?.value.trim() || '';

  if (!title) return;

  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const defaultExt = platform === 'vr' ? '.txt' : '.jar';
  const fileName = pendingUploadFileData ? pendingUploadFileData.fileName : `${slug}-${version}${defaultExt}`;
  const fileSize = pendingUploadFileData ? pendingUploadFileData.fileSize : platform === 'vr' ? '1.0 KB' : '24.0 KB';

  const newRelease = {
    id: `${slug}-${Date.now()}`,
    title,
    slug,
    platform,
    category,
    version,
    mcVersions: platform === 'vr' ? ['Quest 2', 'Quest 3', 'Quest 3S'] : ['1.21', '1.21.4'],
    fileName,
    fileSize,
    downloads: 1,
    updatedAt: 'Dec 2026',
    entrypoint: platform === 'fabric' ? `com.verzzila.${slug.replace(/-/g, '')}.Main` : undefined,
    clientEntrypoint: platform === 'fabric' ? `com.verzzila.${slug.replace(/-/g, '')}.Client` : undefined,
    mixins: platform === 'fabric' ? [`com.verzzila.${slug.replace(/-/g, '')}.mixin.CoreMixin`] : undefined,
    commands:
      platform === 'vr' && rawCommands
        ? rawCommands
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .map((cmd) => ({ cmd, prop: cmd, val: '', desc: 'Custom ADB shell command.' }))
        : undefined,
    rawText: platform === 'vr' ? rawCommands : undefined,
    uploadedBase64: pendingUploadFileData ? pendingUploadFileData.base64 : undefined,
    summary
  };

  releases.unshift(newRelease);
  saveReleases();
  renderAll();
  event.target.reset();
  closeUploadModal();
  showToast(`Published ${title} to VerzzilaVault`);
}

function setFilter(filter) {
  activeFilter = filter;
  document.querySelectorAll('[data-filter]').forEach((btn) => {
    const isMatch = btn.getAttribute('data-filter') === filter;
    btn.classList.toggle('bg-emerald-500/20', isMatch);
    btn.classList.toggle('text-emerald-300', isMatch);
    btn.classList.toggle('border-emerald-500/40', isMatch);
    btn.classList.toggle('bg-white/5', !isMatch);
    btn.classList.toggle('text-slate-300', !isMatch);
    btn.classList.toggle('border-white/10', !isMatch);
  });
  renderCards();
}

function renderAll() {
  renderStats();
  renderCards();
}

document.addEventListener('DOMContentLoaded', () => {
  renderAll();

  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderCards();
    });
  }

  const fileInput = document.getElementById('upload-file-input');
  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        handleFileSelection(e.target.files[0]);
      }
    });
  }

  const dropzone = document.getElementById('upload-dropzone');
  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dropzone-active');
    });
    dropzone.addEventListener('dragleave', () => {
      dropzone.classList.remove('dropzone-active');
    });
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dropzone-active');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFileSelection(e.dataTransfer.files[0]);
      }
    });
  }
});