// One ghost: a person in a real browser, with a recording and a list of things that went wrong.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

export const PERSONAS = {
  ivy: { name: 'Impatient Ivy', about: 'Double-clicks everything.', color: '#ff7a59', viewport: [1100, 760] },
  ken: { name: 'Keyboard Ken', about: 'Never touches a mouse.', color: '#4f8cff', viewport: [1100, 760] },
  tess: { name: 'Tiny-screen Tess', about: 'Uses a small old phone.', color: '#c65bff', viewport: [320, 568], mobile: true },
  bob: { name: 'Back-button Bob', about: 'Wanders off halfway and comes back.', color: '#f0b400', viewport: [1100, 760] },
  charlie: { name: 'Chaos Charlie', about: 'Has an unusual name and pastes strange things.', color: '#19b38a', viewport: [1100, 760] },
};
export const isLocal = h => ['localhost', '127.0.0.1', '[::1]'].includes(h) || h.endsWith('.localhost') || h.endsWith('.test');
const RISKY = /\b(pay|buy|order|purchase|checkout|delete|remove|cancel|unsubscribe|send|publish|transfer|log ?out|sign ?out)\b/i;

export function loadPlaywright() {
  const roots = [process.cwd(), process.env.CLAUDE_PLUGIN_DATA].filter(Boolean);
  try { roots.push(path.dirname(execFileSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).trim())); } catch {}
  for (const r of roots) for (const m of ['playwright', '@playwright/test']) for (const base of [r, path.join(r, 'node_modules/')])
    try { return createRequire(path.join(base, 'x.js'))(m); } catch {}
  throw new Error('Playwright is not installed. Run: npm install -D playwright && npx playwright install chromium');
}

// Runs inside the page. Counts visible change, and draws the cursor and captions for the recording.
function inPage({ color, name }) {
  if (window.__ghost || window.top !== window) return;
  const g = window.__ghost = { changes: 0, els: [] };
  let host, dot, cap;
  const ui = () => {
    if (host?.isConnected || !document.documentElement) return;
    host = document.createElement('div'); host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    const s = host.attachShadow({ mode: 'closed' });
    dot = document.createElement('div'); dot.style.cssText = `position:absolute;left:-40px;top:-40px;width:26px;height:26px;margin:-13px;border-radius:50%;background:${color};opacity:.75;box-shadow:0 0 0 6px ${color}44;transition:left .25s,top .25s,transform .12s`;
    cap = document.createElement('div'); cap.style.cssText = 'position:absolute;left:12px;right:12px;bottom:12px;margin:auto;width:fit-content;max-width:90%;padding:9px 14px;border-radius:12px;background:#15131eee;color:#fff;font:600 15px/1.35 system-ui,sans-serif;display:none';
    s.append(dot, cap); document.documentElement.append(host);
  };
  g.point = (x, y, down) => { ui(); if (dot) { dot.style.left = x + 'px'; dot.style.top = y + 'px'; dot.style.transform = down ? 'scale(.6)' : ''; } };
  g.say = t => { ui(); if (cap) { cap.textContent = `${name}: ${t}`; cap.style.display = 'block'; } };
  new MutationObserver(l => { for (const m of l) if (![...m.addedNodes, ...m.removedNodes].includes(host)) g.changes++; })
    .observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  g.scan = () => {
    const base = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[onclick]';
    const all = [...document.querySelectorAll('body *')].filter(e => {
      if (e === host) return false;
      const cs = getComputedStyle(e);
      if (!e.matches(base)) { if (cs.cursor !== 'pointer' || e.closest('a,button,label,summary,[role=button]') || getComputedStyle(e.parentElement).cursor === 'pointer') return false; }
      const r = e.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.opacity !== '0' && !e.disabled;
    });
    g.els = all;
    return all.map((e, i) => {
      const r = e.getBoundingClientRect(), label = (e.getAttribute('aria-label') || (e.labels?.[0]?.innerText) || (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) ? e.placeholder || e.name : e.innerText) || e.title || e.id || e.tagName.toLowerCase()).trim().replace(/\s+/g, ' ').slice(0, 60);
      const type = e.tagName === 'INPUT' ? e.type : e.tagName.toLowerCase();
      return { i, label, type, field: /^(INPUT|TEXTAREA)$/.test(e.tagName) && !/^(submit|button|reset|image|checkbox|radio|file|range|color)$/.test(e.type), toggle: /^(checkbox|radio|select|select-one|file|range|color)$/.test(type),
        submit: !!e.form && (e.type === 'submit'), href: e.tagName === 'A' ? e.href : '', target: e.target || '', roving: e.tabIndex < 0 && /^(tab|menuitem|option|radio|treeitem|gridcell)$/.test(e.getAttribute('role') || ''),
        value: e.value ?? '', x: r.x, y: r.y, w: r.width, h: r.height, inline: getComputedStyle(e).display === 'inline' };
    });
  };
}

export class Ghost {
  constructor({ id, persona, url, dir, speed = 1 }) { Object.assign(this, { id, persona, url, dir, speed, findings: [], steps: [], requests: [], inflight: 0 }); this.origin = new URL(url).origin; this.local = isLocal(new URL(url).hostname); }
  t() { return Math.max(0, (Date.now() - this.t0) / 1000); }
  async start(browser) {
    const [width, height] = this.persona.viewport;
    this.ctx = await browser.newContext({ viewport: { width, height }, hasTouch: !!this.persona.mobile, isMobile: !!this.persona.mobile, recordVideo: { dir: this.dir, size: { width, height } } });
    await this.ctx.addInitScript(inPage, { color: this.persona.color, name: this.persona.name });
    // Ghosts stay in the building: no top-level trips to other sites.
    await this.ctx.route('**/*', r => r.request().isNavigationRequest() && !r.request().frame().parentFrame() && new URL(r.request().url()).origin !== this.origin ? r.abort() : r.continue());
    this.page = await this.ctx.newPage(); this.t0 = Date.now();
    const p = this.page;
    this.ctx.on('page', x => { if (x !== p) { this.popup = true; x.close().catch(() => {}); } });
    p.on('dialog', d => { this.dialog = true; d.dismiss().catch(() => {}); });
    p.on('pageerror', e => this.find('high', 'The page crashed in the background', `JavaScript error: ${e.message.slice(0, 200)}`, 'js:' + e.message));
    p.on('request', r => { this.inflight++; this.requests.push({ at: Date.now(), m: r.method(), url: r.url(), body: r.postData() || '' }); });
    const done = () => { this.inflight = Math.max(0, this.inflight - 1); }; p.on('requestfinished', done); p.on('requestfailed', done);
    p.on('response', r => { const s = r.status(), u = new URL(r.url()); if (s < 400 || u.origin !== this.origin || u.pathname === '/favicon.ico') return;
      this.find(s >= 500 ? 'high' : 'medium', s >= 500 ? 'The server broke' : `Request refused or missing (${s})`, `${r.request().method()} ${u.pathname} answered ${s}.`, `http:${s}:${u.pathname}`); });
    await p.goto(this.url, { waitUntil: 'load', timeout: 20000 }); await this.settle();
  }
  find(severity, title, detail, key) {
    if (this.findings.some(f => f.key === key)) return;
    const f = { severity, title, detail, key, ghost: this.id, t: +this.t().toFixed(1), after: this.steps.at(-1)?.text || 'opened the page', page: this.page ? new URL(this.page.url()).pathname : '' };
    this.findings.push(f); this.say(title, true);
  }
  async say(t, quiet) { if (!quiet) this.steps.push({ t: +this.t().toFixed(1), text: t }); await this.page?.evaluate(x => window.__ghost?.say(x), t).catch(() => {}); }
  pause(ms) { return new Promise(r => setTimeout(r, ms * this.speed)); }
  async settle(max = 5000) { const end = Date.now() + max; let quiet = 0; while (Date.now() < end && quiet < 3) { await new Promise(r => setTimeout(r, 90)); quiet = this.inflight ? 0 : quiet + 1; } await this.page.waitForLoadState('domcontentloaded').catch(() => {}); }
  async scan() { for (let n = 0; n < 3; n++) try { return await this.page.evaluate(() => window.__ghost?.scan() || []); } catch { await this.settle(1500); } return []; }
  handle(i) { return this.page.evaluateHandle(n => window.__ghost.els[n], i).then(h => h.asElement()); }
  changes() { return this.page.evaluate(() => [performance.timeOrigin, window.__ghost?.changes, location.href, scrollY, document.activeElement?.tagName].join('|')).catch(() => 'moving'); }
  async point(h) { await h.scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {}); const b = await h.boundingBox(); if (!b) return null; const x = b.x + b.width / 2, y = b.y + b.height / 2; await this.page.evaluate(([x, y]) => window.__ghost?.point(x, y), [x, y]).catch(() => {}); await this.pause(320); return { x, y }; }

  async click(el, { double = false, key = false } = {}) {
    if (!this.local && RISKY.test(el.label)) return this.say(`I left “${el.label}” alone, because this is not a local site`);
    const h = await this.handle(el.i); if (!h) return;
    await this.say(`${key ? 'I press Enter on' : double ? 'I double-click' : 'I tap'} “${el.label}”`);
    const at = await this.point(h); if (!at) return;
    const vw = this.persona.viewport[0];
    if (at.x > vw || at.x < 0) this.find('high', 'A button is off the edge of the screen', `“${el.label}” cannot be tapped at ${vw}px wide without scrolling sideways.`, 'off:' + el.label);
    else if (!key) { const over = await h.evaluate(e => { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; const t = document.elementFromPoint(x, y); return t && t !== e && !e.contains(t) && !t.contains(e) && !e.labels?.[0]?.contains(t) ? (t.innerText || t.tagName).trim().slice(0, 40) : ''; }).catch(() => ''); if (over) this.find('medium', 'Something is covering a button', `“${el.label}” sits underneath “${over}”.`, 'cover:' + el.label); }
    const before = await this.changes(), n0 = this.requests.length, began = Date.now(); this.dialog = this.popup = false;
    await this.page.evaluate(([x, y]) => window.__ghost?.point(x, y, true), [at.x, at.y]).catch(() => {});
    if (key) { await h.focus().catch(() => {}); await this.page.keyboard.press('Enter'); }
    else { await this.page.mouse.click(at.x, at.y); if (double) { await new Promise(r => setTimeout(r, 90)); await this.page.mouse.click(at.x, at.y); } }
    let first = null; while (Date.now() - began < 2500 && first === null) { await new Promise(r => setTimeout(r, 60)); if (await this.changes() !== before || this.dialog || this.popup) first = Date.now() - began; else if (!this.inflight && Date.now() - began > 900) break; }
    await this.settle(); await this.page.evaluate(([x, y]) => window.__ghost?.point(x, y), [at.x, at.y]).catch(() => {});
    const sent = this.requests.slice(n0);
    if (double) { const w = sent.filter(r => !/^(GET|HEAD|OPTIONS)$/.test(r.m) && r.url.startsWith(this.origin)); const twice = w.find((r, i) => w.some((q, j) => j > i && q.m === r.m && q.url === r.url && q.body === r.body));
      if (twice) this.find('high', 'One double-click did it twice', `“${el.label}” sent ${twice.m} ${new URL(twice.url).pathname} ${w.filter(q => q.url === twice.url).length} times with the same details.`, 'twice:' + twice.url); }
    if (first === null && !sent.length && !el.toggle && !el.field && !el.href) this.find('medium', 'A button does nothing', `“${el.label}” was pressed and nothing changed, loaded or opened.`, 'dead:' + el.label);
    else if (first === null && sent.length) this.find('medium', 'No sign that anything is happening', `After “${el.label}” the screen did not change for 2.5 seconds.`, 'slow:' + el.label);
    await this.pause(450);
  }
  async type(el, text, why) { const h = await this.handle(el.i); if (!h) return; await this.say(why || `I fill in “${el.label}”`); await this.point(h); await h.fill(text, { timeout: 2000 }).catch(() => {}); await this.pause(300); }
  async finish() { await this.pause(700); const v = this.page.video(); await this.ctx.close(); const file = `${this.id}.webm`; try { fs.renameSync(await v.path(), path.join(this.dir, file)); } catch {}
    return { id: this.id, ...this.persona, video: file, findings: this.findings, steps: this.steps }; }
}

const NORMAL = el => /mail/i.test(el.type + el.label) ? 'sam@example.com' : el.type === 'number' ? '2' : el.type === 'tel' || /phone/i.test(el.label) ? '01632960123' : el.type === 'date' ? '2030-01-15' : el.type === 'url' ? 'https://example.com' : el.type === 'password' ? 'not-a-real-password-1' : 'Sam Example';
const ODD = (el, n) => /mail/i.test(el.type + el.label) ? 'o’brien+test@example.com'.replace('’', "'") : el.type === 'number' ? '-1' : ['date', 'tel', 'url', 'password'].includes(el.type) ? NORMAL(el) : ["Zoë O'Brien-Ñandú 🦄", 'A'.repeat(3000), '   '][n % 3];

// How each habit plays out. Everything is chosen in a fixed order, so the same app gives the same night.
export async function wander(g, steps = 14) {
  const id = g.id, seen = new Set(); let round = 0;
  const key = el => new URL(g.page.url()).pathname + '|' + el.type + '|' + el.label;
  const checked = new Set();
  for (let n = 0; n < steps; n++) {
    let els = await g.scan(); const here = new URL(g.page.url()).pathname;
    if (!checked.has(here)) { checked.add(here); await arrive(g, els); els = await g.scan(); }
    const fields = els.filter(e => e.field);
    const fresh = els.filter(e => !e.field && !e.toggle && !seen.has(key(e)) && !(e.href && new URL(e.href).origin !== g.origin));
    const next = fresh.find(e => !e.submit && !e.href) || fresh.find(e => e.submit) || fresh[0];
    if (!next) { if (id === 'charlie' && fields.length && round < 2) { round++; for (const k of [...seen]) if (k.startsWith(here + '|')) seen.delete(k); continue; } if (here !== new URL(g.url).pathname) { await g.say('Nothing left here, so I go back to the start'); await g.page.goto(g.url); await g.settle(); if ((await g.scan()).some(e => !e.field && !e.toggle && !seen.has(key(e)) && !(e.href && new URL(e.href).origin !== g.origin))) continue; } break; }
    if (next.submit) { for (const f of fields.filter(f => !f.value || id === 'charlie')) await g.type(f, id === 'charlie' ? ODD(f, round) : NORMAL(f)); els = await g.scan(); }
    const now = els.find(e => key(e) === key(next)); seen.add(key(next)); if (!now) continue;
    await g.click(now, { double: id === 'ivy', key: id === 'ken' });
  }
  await g.say(g.findings.length ? `I am done. I hit ${g.findings.length} problem${g.findings.length > 1 ? 's' : ''}` : 'I am done. That all worked');
}
async function arrive(g, els) {
  const p = g.page;
  if (g.id === 'ken') {
    await g.say('I press Tab to see what I can reach');
    await p.evaluate(() => { window.__ghost.got = new Set(); document.activeElement?.blur?.(); });
    for (let i = 0; i < Math.min(80, els.length + 8); i++) { await p.keyboard.press('Tab'); await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); window.__ghost.got.add(e); window.__ghost.point(r.x + r.width / 2, r.y + r.height / 2); }); await g.pause(70); }
    const got = new Set(await p.evaluate(() => window.__ghost.els.map((e, i) => window.__ghost.got.has(e) ? i : -1)));
    for (const e of els) if (!got.has(e.i) && e.type !== 'radio' && !e.roving && els.length < 72) g.find('high', 'Keyboard users cannot reach this', `“${e.label}” looks clickable, but Tab never lands on it.`, 'tab:' + e.label);
  }
  if (g.id === 'tess') {
    const w = await p.evaluate(() => { const over = document.documentElement.scrollWidth - innerWidth; return { over, vw: innerWidth }; });
    const vw = g.persona.viewport[0], cut = els.filter(e => e.x + e.w > vw + 2);
    if (w.over > 2 || w.vw > vw + 2) g.find('high', 'The page does not fit a small phone', `It is wider than ${vw}px${cut.length ? `, and ${cut.slice(0, 3).map(e => `“${e.label}”`).join(', ')} run${cut.length === 1 ? 's' : ''} off the side` : ''}.`, 'wide:' + p.url());
    for (const e of els.filter(e => !e.inline && !e.toggle && (e.w < 24 || e.h < 24)).slice(0, 2)) g.find('low', 'A tap target is very small', `“${e.label}” is ${Math.round(e.w)}×${Math.round(e.h)} pixels. 24×24 is the usual minimum.`, 'small:' + e.label);
  }
  if (g.id === 'bob') {
    const f = els.filter(e => e.field && e.type !== 'password'); if (!f.length) return;
    for (const e of f) await g.type(e, NORMAL(e));
    await g.say('I wander off to another page, then come back'); await g.pause(500);
    await p.goto('about:blank'); await p.goBack({ waitUntil: 'load' }).catch(() => {}); await g.settle(); await g.pause(500);
    const now = await g.scan(), lost = f.filter(e => now.find(x => x.field && x.label === e.label)?.value === '');
    if (lost.length) g.find('medium', 'Everything I typed is gone', `After leaving and coming back, ${lost.map(e => `“${e.label}”`).join(', ')} ${lost.length > 1 ? 'were' : 'was'} empty.`, 'lost:' + new URL(p.url()).pathname);
  }
}
