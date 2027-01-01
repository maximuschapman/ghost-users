import fs from 'node:fs';
import path from 'node:path';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rank = { high: 0, medium: 1, low: 2 };
export function writeReport(dir, url, ghosts) {
  const merged = new Map();
  for (const f of ghosts.flatMap(g => g.findings)) merged.has(f.key) ? merged.get(f.key).by.push(f.ghost) : merged.set(f.key, { ...f, by: [f.ghost] });
  const all = [...merged.values()].sort((a, b) => rank[a.severity] - rank[b.severity]);
  fs.writeFileSync(path.join(dir, 'findings.json'), JSON.stringify({ url, problems: all, ghosts }, null, 2));
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ghost Users report</title><style>
:root{color-scheme:light dark;--bg:light-dark(#f6f5f9,#121019);--card:light-dark(#fff,#1d1a28);--ink:light-dark(#1b1726,#f2eefb);--dim:light-dark(#625c72,#a9a1bd)}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}main{max-width:960px;margin:auto;padding:40px 20px}h1{margin:0;font-size:32px;line-height:1.15;text-wrap:balance}.dim{color:var(--dim)}
section{background:var(--card);border-radius:16px;padding:22px;margin-top:22px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px}@media(max-width:720px){section{grid-template-columns:minmax(0,1fr)}}
video{width:100%;max-height:420px;border-radius:10px;background:#000}h2{margin:0;font-size:20px}ul{list-style:none;padding:0;margin:14px 0 0}li{margin:0 0 14px}button{font:inherit;font-weight:650;text-align:left;border:0;background:none;color:inherit;padding:0;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.tag{font-size:13px;font-weight:650}.high{color:light-dark(#b3261e,#ff8a80)}.medium{color:light-dark(#8a5a00,#ffc857)}.low{color:var(--dim)}details{margin-top:12px}</style>
<main><h1>${all.length ? `${all.length} thing${all.length > 1 ? 's' : ''} went wrong` : 'Nothing went wrong'}</h1><p class="dim">${esc(ghosts.length)} ghosts visited ${esc(url)}. Press a problem to watch it happen.</p>
${ghosts.map((g, i) => `<section><div><video id="v${i}" src="${esc(g.video)}" controls muted preload="metadata"></video></div><div><h2 style="border-left:6px solid ${esc(g.color)};padding-left:10px">${esc(g.name)}</h2><div class="dim">${esc(g.about)}</div>
<ul>${g.findings.map(f => `<li><span class="tag ${esc(f.severity)}">${esc(f.severity)}</span><br><button data-v="v${i}" data-t="${Math.max(0, f.t - 2)}">${esc(f.title)}</button><div>${esc(f.detail)}</div></li>`).join('') || '<li>No problems.</li>'}</ul>
<details><summary>What they did</summary><ol>${g.steps.map(s => `<li style="margin:4px 0">${esc(s.text)}</li>`).join('')}</ol></details></div></section>`).join('')}</main>
<script>document.addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(b){const v=document.getElementById(b.dataset.v);v.currentTime=+b.dataset.t;v.play();v.scrollIntoView({block:'nearest'})}})</script></html>`;
  fs.writeFileSync(path.join(dir, 'report.html'), html);
  return all;
}
