const APPLE_MARK = `<svg width="13" height="16" viewBox="0 0 14 17" fill="currentColor"><path d="M11.6 9.1c0-1.9 1.5-2.8 1.6-2.9-.9-1.3-2.2-1.4-2.7-1.5-1.1-.1-2.2.7-2.8.7-.6 0-1.5-.7-2.5-.6-1.3 0-2.5.8-3.1 1.9-1.3 2.3-.3 5.7.9 7.5.6.9 1.4 1.9 2.4 1.8.9 0 1.3-.6 2.5-.6 1.1 0 1.5.6 2.5.6 1 0 1.7-.9 2.3-1.8.7-1 1-2.1 1-2.1-.1 0-2.1-.8-2.1-3ZM9.7 3.4c.5-.6.9-1.5.8-2.4-.8 0-1.7.5-2.2 1.1-.5.6-.9 1.4-.8 2.3.9.1 1.7-.4 2.2-1Z"/></svg>`;
const WIFI_SVG = `<svg width="15" height="11" viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M1.5 4.2C5.2 0.8 10.8 0.8 14.5 4.2"/><path d="M4.2 7.1C6.4 5.1 9.6 5.1 11.8 7.1"/><circle cx="8" cy="10.2" r="1.2" fill="currentColor" stroke="none"/></svg>`;
const CC_SVG = `<svg width="15" height="12" viewBox="0 0 16 13" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="1" y="1" width="14" height="4.5" rx="2.2"/><circle cx="4" cy="3.25" r="1.3" fill="currentColor"/><rect x="1" y="7.5" width="14" height="4.5" rx="2.2"/><circle cx="12" cy="9.75" r="1.3" fill="currentColor"/></svg>`;

const FALLBACK_MAC_ICONS = {
  finder: `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#2196F3"/><path d="M24 0H37C43.1 0 48 4.9 48 11V37C48 43.1 43.1 48 37 48H24V0Z" fill="#64B5F6"/><circle cx="16" cy="18" r="2.2" fill="#0D2A4A"/><circle cx="32" cy="18" r="2.2" fill="#0D2A4A"/><path d="M14 29C18 33 30 33 34 29" fill="none" stroke="#0D2A4A" stroke-width="2.5" stroke-linecap="round"/></svg>`,
  safari: `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#FFF"/><circle cx="24" cy="24" r="18" fill="#007AFF"/><polygon points="24,11 27,24 24,37 21,24" fill="#FFF" transform="rotate(42 24 24)"/><polygon points="24,11 27,24 21,24" fill="#FF3B30" transform="rotate(42 24 24)"/></svg>`,
  messages: `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#28C840"/><path d="M24 12C15.7 12 9 17.5 9 24.3C9 28.2 11.2 31.6 14.5 33.8L12.2 38.2L19.4 36C20.9 36.4 22.4 36.6 24 36.6C32.3 36.6 39 31.1 39 24.3C39 17.5 32.3 12 24 12Z" fill="#FFF"/></svg>`,
  notes: `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#FFF"/><path d="M0 11C0 4.9 4.9 0 11 0H37C43.1 0 48 4.9 48 11V14H0V11Z" fill="#F6C82B"/><path d="M10 22H38M10 29H38M10 36H28" stroke="#D2D2D7" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  terminal: `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#1C1E26"/><path d="M12 18L19 24L12 30" fill="none" stroke="#5DF577" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M23 30H35" stroke="#E2E8F0" stroke-width="2.8" stroke-linecap="round"/></svg>`,
  settings: `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#8E8E93"/><circle cx="24" cy="24" r="11" fill="none" stroke="#FFF" stroke-width="4" stroke-dasharray="5 3.5"/><circle cx="24" cy="24" r="4" fill="#FFF"/></svg>`,
  mail: `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="#0A84FF"/><rect x="9" y="14" width="30" height="20" rx="3" fill="#FFF"/><path d="M11 16L24 26L37 16" fill="none" stroke="#0A84FF" stroke-width="2"/></svg>`,
};

export function macIcon(name, { iconBase = null, size = 44 } = {}) {
  if (iconBase) return `<img src="${iconBase}/${name}.png" alt="${name}" style="width:${size}px;height:${size}px;display:block">`;
  return `<div style="width:${size}px;height:${size}px;display:flex">${FALLBACK_MAC_ICONS[name] || FALLBACK_MAC_ICONS.finder}</div>`;
}

export function menuBar({ appName = 'Notes', menus = ['File', 'Edit', 'View', 'Window', 'Help'], trayHtml = '', time = 'Fri Dec 4  9:41 AM' } = {}) {
  return `
    <div class="mac-menubar">
      <div class="mac-menu-left">
        ${APPLE_MARK}
        <span class="mac-menu-app">${appName}</span>
        ${menus.map(m => `<span>${m}</span>`).join('')}
      </div>
      <div class="mac-menu-right">
        ${trayHtml}
        ${WIFI_SVG}
        ${CC_SVG}
        <span>${time}</span>
      </div>
    </div>`;
}

export function menuDropdown({ items = [], right = 118, width = 268 } = {}) {
  return `
    <div class="mac-dropdown mac-glass" style="right:${right}px;width:${width}px">
      ${items.map(it => {
        if (it === '---') return `<div class="mac-dd-sep"></div>`;
        const cls = it.selected ? 'selected' : (it.muted ? 'muted' : '');
        return `<div class="mac-dd-row ${cls}"><div class="mac-dd-left"><span class="mac-dd-check">${it.checked ? '✓' : ''}</span><span>${it.label}</span></div>${it.key ? `<span class="mac-dd-key">${it.key}</span>` : ''}</div>`;
      }).join('')}
    </div>`;
}

export function macDock({ iconBase = null, apps = ['finder', 'safari', 'messages', 'notes', 'terminal', 'settings'], active = ['finder', 'notes'], custom = null } = {}) {
  const activeSet = new Set(active);
  return `
    <div class="mac-dock">
      ${apps.map(id => `<div class="mac-dock-item">${macIcon(id, { iconBase, size: 44 })}${activeSet.has(id) ? '<div class="mac-dock-dot"></div>' : '<div style="height:4px"></div>'}</div>`).join('')}
      ${custom ? `<div class="mac-dock-sep"></div><div class="mac-dock-item">${custom.html}<div class="mac-dock-dot"></div></div>` : ''}
    </div>`;
}

export function macWindow({ title = '', x = 140, y = 76, w = 880, h = 540, dark = false, toolbarRight = '', bodyHtml = '' } = {}) {
  return `
    <div class="mac-window ${dark ? 'dark' : ''}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">
      <div class="mac-titlebar">
        <div class="mac-lights"><span class="mac-light r"></span><span class="mac-light y"></span><span class="mac-light g"></span></div>
        <div class="mac-win-title">${title}</div>
        <div style="min-width:52px;display:flex;justify-content:flex-end">${toolbarRight}</div>
      </div>
      <div style="flex:1;overflow:hidden;display:flex;flex-direction:column">${bodyHtml}</div>
    </div>`;
}

export function macNotification({ iconHtml, title, subtitle, time = 'now', dark = false } = {}) {
  return `
    <div class="mac-notif ${dark ? 'mac-glass-dark' : 'mac-glass'}">
      <div class="mac-notif-icon">${iconHtml}</div>
      <div style="flex:1;min-width:0">
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <span class="mac-notif-title">${title}</span>
          <span style="font-size:11.5px;opacity:.55">${time}</span>
        </div>
        <div class="mac-notif-sub" ${dark ? 'style="color:rgba(255,255,255,0.78)"' : ''}>${subtitle}</div>
      </div>
    </div>`;
}

export function terminalWindow({ title = 'zsh — 88×24', x = 220, y = 130, w = 840, h = 420, lines = [] } = {}) {
  return macWindow({
    title, x, y, w, h, dark: true,
    bodyHtml: `<div class="mac-term-body">${lines.join('<br>')}</div>`,
  });
}

export function macDesktop(innerHtml, { lightWall = false } = {}) {
  return `<div class="mac-desktop ${lightWall ? 'light-wall' : ''}">${innerHtml}</div>`;
}
