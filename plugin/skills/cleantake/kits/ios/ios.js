const FALLBACK_ICONS = {
  messages: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="url(#g-msg)"/><defs><linearGradient id="g-msg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#5DF577"/><stop offset="100%" stop-color="#22C543"/></linearGradient></defs><path d="M30 14C19.5 14 11 20.9 11 29.4C11 34.2 13.7 38.5 17.9 41.3C17.3 44.1 15.6 46.5 14.8 47.5C18.2 47.2 21.8 45.7 24.1 44.1C26 44.6 28 44.9 30 44.9C40.5 44.9 49 38 49 29.4C49 20.9 40.5 14 30 14Z" fill="#FFF"/></svg>`,
  mail: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="url(#g-mail)"/><defs><linearGradient id="g-mail" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#0284C7"/></linearGradient></defs><rect x="12" y="17" width="36" height="26" rx="4" fill="#FFF" fill-opacity="0.92"/><path d="M14 19L30 32L46 19" fill="none" stroke="#0284C7" stroke-width="2.4" stroke-linejoin="round"/></svg>`,
  notes: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#FFF"/><path d="M0 14C0 6.3 6.3 0 14 0H46C53.7 0 60 6.3 60 14V18H0V14Z" fill="#F6C82B"/><path d="M12 28H48M12 37H48M12 46H34" stroke="#D2D2D7" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  safari: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#FFF"/><circle cx="30" cy="30" r="22" fill="#007AFF"/><polygon points="30,15 34,30 30,45 26,30" fill="#FFF" transform="rotate(42 30 30)"/><polygon points="30,15 34,30 26,30" fill="#FF3B30" transform="rotate(42 30 30)"/></svg>`,
  airdrop: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#FFF"/><g fill="none" stroke="#007AFF" stroke-width="2.8" stroke-linecap="round"><path d="M15 41A18 18 0 1 1 45 41"/><path d="M20 37A12 12 0 1 1 40 37"/><path d="M25 33A6 6 0 1 1 35 33"/><circle cx="30" cy="31" r="2.2" fill="#007AFF" stroke="none"/></g></svg>`,
  photos: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#FFF"/><g opacity="0.88"><ellipse cx="30" cy="18" rx="6" ry="10" fill="#FF9500"/><ellipse cx="42" cy="30" rx="10" ry="6" fill="#FF2D55"/><ellipse cx="30" cy="42" rx="6" ry="10" fill="#5856D6"/><ellipse cx="18" cy="30" rx="10" ry="6" fill="#34C759"/></g></svg>`,
  calendar: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#FFF"/><text x="30" y="19" text-anchor="middle" font-size="11" font-weight="700" fill="#FF3B30" font-family="-apple-system,sans-serif">FRI</text><text x="30" y="47" text-anchor="middle" font-size="28" font-weight="600" fill="#111" font-family="-apple-system,sans-serif">4</text></svg>`,
  facetime: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#34C759"/><rect x="13" y="20" width="22" height="20" rx="4" fill="#FFF"/><polygon points="36,26 47,20 47,40 36,34" fill="#FFF"/></svg>`,
  maps: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#E9F5EA"/><path d="M0 36H60M28 0V60" stroke="#FFF" stroke-width="6"/><path d="M28 0V60" stroke="#007AFF" stroke-width="3"/><circle cx="38" cy="22" r="7" fill="#FF3B30"/></svg>`,
  clock: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#1C1C1E"/><circle cx="30" cy="30" r="21" fill="#FFF"/><path d="M30 30V17M30 30L40 34" stroke="#111" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  reminders: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#FFF"/><circle cx="16" cy="19" r="3.5" fill="#007AFF"/><circle cx="16" cy="30" r="3.5" fill="#FF3B30"/><circle cx="16" cy="41" r="3.5" fill="#FF9500"/><path d="M25 19H47M25 30H47M25 41H47" stroke="#C7C7CC" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  settings: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#8E8E93"/><circle cx="30" cy="30" r="14" fill="none" stroke="#FFF" stroke-width="5" stroke-dasharray="6 4"/><circle cx="30" cy="30" r="5" fill="#FFF"/></svg>`,
  appstore: `<svg viewBox="0 0 60 60"><rect width="60" height="60" rx="14" fill="#007AFF"/><path d="M30 14L17 42M30 14L43 42M16 35H44" stroke="#FFF" stroke-width="4" stroke-linecap="round"/></svg>`,
};

const SYMBOLS = {
  chevronL: `<svg width="10" height="17" viewBox="0 0 10 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 1.5L1.5 8.5L8.5 15.5"/></svg>`,
  share: `<svg width="17" height="20" viewBox="0 0 17 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 12.5V2M4.5 5.5L8.5 1.5L12.5 5.5M3 9.5H2.5C1.7 9.5 1 10.2 1 11V17.5C1 18.3 1.7 19 2.5 19H14.5C15.3 19 16 18.3 16 17.5V11C16 10.2 15.3 9.5 14.5 9.5H14"/></svg>`,
  lock: `<svg width="11" height="13" viewBox="0 0 11 13" fill="currentColor" opacity="0.72"><path d="M8.5 5.5H8V3.8C8 2.2 6.9 1 5.5 1S3 2.2 3 3.8v1.7h-.5C1.7 5.5 1 6.2 1 7v4c0 .8.7 1.5 1.5 1.5h6c.8 0 1.5-.7 1.5-1.5V7c0-.8-.7-1.5-1.5-1.5ZM4.3 3.8c0-.7.5-1.3 1.2-1.3s1.2.6 1.2 1.3v1.7H4.3V3.8Z"/></svg>`,
  tabs: `<svg width="17" height="17" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="2" y="5" width="10" height="10" rx="2.5"/><path d="M6 5V4C6 2.9 6.9 2 8 2H14C15.1 2 16 2.9 16 4V10C16 11.1 15.1 12 14 12H12"/></svg>`,
  video: `<svg width="21" height="15" viewBox="0 0 21 15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="1" y="1.5" width="13" height="12" rx="3"/><path d="M14 5.5L19.5 2.5V12.5L14 9.5"/></svg>`,
  plus: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 2.5V13.5M2.5 8H13.5"/></svg>`,
  mic: `<svg width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="4" y="1" width="6" height="10" rx="3"/><path d="M1.5 8.5C1.5 11.5 4 13.8 7 13.8C10 13.8 12.5 11.5 12.5 8.5M7 13.8V17"/></svg>`,
  flashlight: `<svg width="16" height="24" viewBox="0 0 16 24" fill="none" stroke="#FFF" stroke-width="1.7" stroke-linejoin="round"><path d="M3 2H13V6L10.5 9V22H5.5V9L3 6V2Z"/><circle cx="8" cy="13" r="1.2" fill="#FFF"/></svg>`,
  camera: `<svg width="22" height="18" viewBox="0 0 22 18" fill="none" stroke="#FFF" stroke-width="1.7" stroke-linejoin="round"><path d="M2 5.5C2 4.4 2.9 3.5 4 3.5H6.5L8 1.5H14L15.5 3.5H18C19.1 3.5 20 4.4 20 5.5V14.5C20 15.6 19.1 16.5 18 16.5H4C2.9 16.5 2 15.6 2 14.5V5.5Z"/><circle cx="11" cy="10" r="3.2"/></svg>`,
  close: `<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2L10 10M10 2L2 10"/></svg>`,
  link: `<svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7.5 10.5L10.5 7.5M6.5 13.5L5.2 14.8C3.9 16.1 1.8 16.1 0.5 14.8C-0.8 13.5 -0.8 11.4 0.5 10.1L3.3 7.3C4.6 6 6.7 6 8 7.3M11.5 4.5L12.8 3.2C14.1 1.9 16.2 1.9 17.5 3.2C18.8 4.5 18.8 6.6 17.5 7.9L14.7 10.7C13.4 12 11.3 12 10 10.7" transform="scale(0.82) translate(1.8 1.8)"/></svg>`,
};

/** Render a real extracted Apple PNG icon (when `iconBase` is provided) or fall back to crisp built-in vector SVG. */
export function icon(name, { iconBase = null, size = 56 } = {}) {
  if (iconBase) {
    if (name === 'airdrop') {
      return `<div style="width:${size}px;height:${size}px;border-radius:${Math.round(size * 0.25)}px;background:linear-gradient(180deg,#FFF,#F2F4FA);display:flex;align-items:center;justify-content:center;border:0.5px solid rgba(0,0,0,0.08);box-shadow:0 4px 12px rgba(0,0,0,0.1)"><img src="${iconBase}/airdrop.png" alt="AirDrop" style="width:${Math.round(size * 0.68)}px;height:${Math.round(size * 0.68)}px;display:block"></div>`;
    }
    return `<img src="${iconBase}/${name}.png" alt="${name}" style="width:${size}px;height:${size}px;display:block">`;
  }
  return `<div style="width:${size}px;height:${size}px;display:flex">${FALLBACK_ICONS[name] || FALLBACK_ICONS.messages}</div>`;
}

export function statusBar({ time = '9:41', light = false, liveActivity = null } = {}) {
  const island = liveActivity
    ? `<div class="ios-island expanded">${liveActivity}</div>`
    : `<div class="ios-island"></div>`;
  return `
    <div class="ios-statusbar ${light ? 'light' : ''}">
      <span class="ios-time">${time}</span>
      ${island}
      <div class="ios-status-icons">
        <svg width="17" height="12" viewBox="0 0 17 12" fill="currentColor"><rect x="0" y="7" width="3" height="5" rx="1"/><rect x="4.5" y="5" width="3" height="7" rx="1"/><rect x="9" y="2.5" width="3" height="9.5" rx="1"/><rect x="13.5" y="0" width="3" height="12" rx="1"/></svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M1.5 4.2C5.2 0.8 10.8 0.8 14.5 4.2"/><path d="M4.2 7.1C6.4 5.1 9.6 5.1 11.8 7.1"/><circle cx="8" cy="10.2" r="1.2" fill="currentColor" stroke="none"/></svg>
        <svg width="26" height="12" viewBox="0 0 26 12" fill="none"><rect x="0.7" y="0.7" width="21.6" height="10.6" rx="3" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.2"/><rect x="2.5" y="2.4" width="16.2" height="7.2" rx="1.6" fill="currentColor"/><path d="M24 4.1V7.9C24.8 7.6 25.3 6.9 25.3 6C25.3 5.1 24.8 4.4 24 4.1Z" fill="currentColor" fill-opacity="0.45"/></svg>
      </div>
    </div>`;
}

export function notificationBanner({ appIcon, title, time = 'now', message, dark = false, floating = true } = {}) {
  return `
    <div class="ios-notif ${dark ? 'ios-glass-dark' : 'ios-glass'} ${floating ? 'floating' : ''}">
      <div class="ios-notif-icon">${appIcon}</div>
      <div class="ios-notif-body">
        <div class="ios-notif-top"><span class="ios-notif-title">${title}</span><span class="ios-notif-time">${time}</span></div>
        <div class="ios-notif-msg">${message}</div>
      </div>
    </div>`;
}

export function lockScreen({ date = 'Friday, December 4', time = '9:41', notifications = [], iconBase = null } = {}) {
  return `
    <div class="ios-wallpaper">
      ${statusBar({ time, light: true })}
      <div class="ios-lock-clock">
        <div class="ios-lock-date">${date}</div>
        <div class="ios-lock-time">${time}</div>
      </div>
      <div class="ios-lock-stack">
        ${notifications.map(n => notificationBanner({
          appIcon: n.appIcon || icon(n.icon || 'messages', { iconBase, size: 42 }),
          title: n.title,
          time: n.time || 'now',
          message: n.message,
          dark: true,
          floating: false,
        })).join('')}
      </div>
      <div class="ios-lock-actions">
        <div class="ios-lock-btn ios-glass-dark">${SYMBOLS.flashlight}</div>
        <div class="ios-lock-btn ios-glass-dark">${SYMBOLS.camera}</div>
      </div>
      <div class="ios-home-bar light"></div>
    </div>`;
}

export function homeScreen({ iconBase = null, customApp = null, widgetHtml = '' } = {}) {
  const apps = [
    ['calendar', 'Calendar'], ['photos', 'Photos'], ['clock', 'Clock'], ['notes', 'Notes'],
    ['reminders', 'Reminders'], ['maps', 'Maps'], ['appstore', 'App Store'], ['settings', 'Settings'],
  ];
  const dock = ['messages', 'safari', 'mail', 'facetime'];
  return `
    <div class="ios-wallpaper">
      ${statusBar({ light: true })}
      <div class="ios-home-grid">
        ${widgetHtml ? `<div class="ios-widget ios-glass-dark">${widgetHtml}</div>` : ''}
        ${customApp ? `<div class="ios-app-tile"><div class="ios-app-icon squircle" style="${customApp.bg}">${customApp.glyph}${customApp.badge ? `<span class="ios-badge">${customApp.badge}</span>` : ''}</div><span class="ios-app-name">${customApp.name}</span></div>` : ''}
        ${apps.map(([id, label]) => `<div class="ios-app-tile"><div class="ios-app-icon">${icon(id, { iconBase, size: 60 })}</div><span class="ios-app-name">${label}</span></div>`).join('')}
      </div>
      <div class="ios-dock ios-glass-dark">
        ${dock.map(id => `<div class="ios-app-icon" style="width:58px;height:58px">${icon(id, { iconBase, size: 58 })}</div>`).join('')}
      </div>
      <div class="ios-home-bar light"></div>
    </div>`;
}

export function imessageScreen({ group = 'Friday Friends', unread = '12', messages = [], linkCardHtml = '', banner = null, iconBase = null } = {}) {
  return `
    ${statusBar({ light: false })}
    ${banner ? notificationBanner({ appIcon: icon('messages', { iconBase, size: 42 }), ...banner, floating: true }) : ''}
    <div class="ios-imsg-nav" style="${banner ? 'margin-top:84px' : ''}">
      <div class="ios-pill-btn ios-glass" style="color:var(--ios-blue)">${SYMBOLS.chevronL}<span>${unread}</span></div>
      <div class="ios-pill-btn ios-glass">${group}</div>
      <div class="ios-circle-btn ios-glass" style="color:var(--ios-blue)">${SYMBOLS.video}</div>
    </div>
    <div class="ios-imsg-thread">
      <div class="ios-imsg-stamp">Today 6:14 PM</div>
      ${messages.map(m => m.out
        ? `<div class="ios-bubble-out">${m.text}</div>`
        : `<div>${m.sender ? `<div class="ios-msg-sender">${m.sender}</div>` : ''}<div class="ios-bubble-in">${m.text}</div></div>`
      ).join('')}
      ${linkCardHtml ? `<div class="ios-link-card">${linkCardHtml}</div><div style="align-self:flex-end;font-size:11px;color:var(--ios-ink-2);margin-top:-4px">Delivered</div>` : ''}
    </div>
    <div class="ios-imsg-composer">
      <div class="ios-circle-btn ios-glass" style="color:var(--ios-ink-2)">${SYMBOLS.plus}</div>
      <div class="ios-imsg-input ios-glass"><span>iMessage</span><span style="color:var(--ios-ink-2)">${SYMBOLS.mic}</span></div>
    </div>
    <div class="ios-home-bar"></div>`;
}

export function shareSheetOverlay({ title, subtitle, coverHtml, contacts = [], iconBase = null } = {}) {
  const apps = [['airdrop', 'AirDrop'], ['messages', 'Messages'], ['mail', 'Mail'], ['notes', 'Notes']];
  return `
    <div class="ios-scrim"></div>
    <div class="ios-share-sheet">
      <div class="ios-grabber"></div>
      <div style="display:flex;align-items:center;gap:12px;padding-bottom:12px;border-bottom:0.5px solid var(--ios-sep)">
        ${coverHtml}
        <div style="flex:1;min-width:0"><div style="font-size:15.5px;font-weight:600">${title}</div><div style="font-size:13px;color:var(--ios-ink-2)">${subtitle}</div></div>
        <div class="ios-circle-btn ios-glass" style="width:32px;height:32px;color:var(--ios-ink-2)">${SYMBOLS.close}</div>
      </div>
      <div class="ios-share-strip">
        ${contacts.map(c => `<div class="ios-share-item"><div class="ios-contact-orb" style="background:${c.bg}">${c.init}<div class="ios-contact-badge">${icon('messages', { iconBase, size: 22 })}</div></div><span>${c.name}</span></div>`).join('')}
      </div>
      <div class="ios-share-strip" style="justify-content:space-around">
        ${apps.map(([id, label]) => `<div class="ios-share-item">${icon(id, { iconBase, size: 56 })}<span>${label}</span></div>`).join('')}
      </div>
      <div class="ios-card" style="border-radius:18px">
        <div style="padding:13px 16px;display:flex;justify-content:space-between;align-items:center;color:var(--ios-blue);font-weight:600;background:rgba(0,122,255,0.08)"><span>Copy Link</span>${SYMBOLS.link}</div>
        <div style="padding:13px 16px;display:flex;justify-content:space-between;align-items:center;border-top:0.5px solid var(--ios-sep)"><span>Add to Home Screen</span><span style="color:var(--ios-ink-2)">${SYMBOLS.plus}</span></div>
      </div>
    </div>`;
}

export function safariBar({ domain = 'potluck.app' } = {}) {
  return `
    <div class="ios-safari-bar">
      <div class="ios-circle-btn ios-glass">${SYMBOLS.chevronL}</div>
      <div class="ios-safari-pill ios-glass">${SYMBOLS.lock}<span>${domain}</span></div>
      <div class="ios-circle-btn ios-glass">${SYMBOLS.share}</div>
      <div class="ios-circle-btn ios-glass">${SYMBOLS.tabs}</div>
    </div>`;
}

export function keyboard({ suggestions = ['"Priya"', 'Hummus', 'Dip'], actionLabel = 'Done' } = {}) {
  return `
    <div class="ios-keyboard">
      <div class="ios-kb-bar">${suggestions.map(s => `<span>${s}</span>`).join('')}</div>
      <div class="ios-kb-row">${'QWERTYUIOP'.split('').map(k => `<div class="ios-kb-key">${k}</div>`).join('')}</div>
      <div class="ios-kb-row">${'ASDFGHJKL'.split('').map(k => `<div class="ios-kb-key">${k}</div>`).join('')}</div>
      <div class="ios-kb-row"><div class="ios-kb-key fn">⇧</div>${'ZXCVBNM'.split('').map(k => `<div class="ios-kb-key">${k}</div>`).join('')}<div class="ios-kb-key fn">⌫</div></div>
      <div class="ios-kb-row"><div class="ios-kb-key fn">123</div><div class="ios-kb-key space">space</div><div class="ios-kb-key action">${actionLabel}</div></div>
    </div>`;
}

export function alertDialog({ title, message, cancel = 'Cancel', confirm = 'Allow' } = {}) {
  return `
    <div class="ios-alert-wrap">
      <div class="ios-alert ios-glass">
        <div class="ios-alert-body">
          <div class="ios-alert-title">${title}</div>
          <div class="ios-alert-msg">${message}</div>
        </div>
        <div class="ios-alert-actions">
          <div class="ios-alert-btn">${cancel}</div>
          <div class="ios-alert-btn">${confirm}</div>
        </div>
      </div>
    </div>`;
}

export function phoneFrame(innerHtml, { bezel = true, screenClass = '' } = {}) {
  const screen = `<div class="ios-screen ${bezel ? '' : 'bare'} ${screenClass}">${innerHtml}</div>`;
  return bezel ? `<div class="ios-bezel">${screen}</div>` : screen;
}
