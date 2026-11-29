// Internal linking, written into dist/ at build time.
//   Hub pages    /  /college/  /shs/  /training/        introduce a school and link down to everything important in it
//   Money pages  programs, admissions, strands, courses  where a visitor applies, enrolls or inquires
//   Spoke pages  calendar, student life, history, blog posts, job openings ...  link up to their hub and money pages
// What it adds
//   1. Related links at the end of every page (PLAN below). Titles and texts come from content/related-links.html,
//      edited in the admin under Site Content > All Pages > Related links. A page hidden from Google is never linked.
//   2. Blog posts link to the programs they talk about, to admissions and to other posts.
//   3. The first mention of a program or service in the text of blog posts and story pages becomes a link.
//   4. The small label above a page heading becomes a breadcrumb back to the hub.
//   5. The top menu is written in the page itself, so crawlers that do not run JavaScript can follow it.
//   6. Every link points straight to the final address (no .html, no index.html, no old address).
// Used by tools/build-cloudflare.js.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://www.pntc.edu.ph';

const read = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
const strip = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.html$/.test(e.name) ? [path.join(d, e.name)] : []);

// pages served at an address that is not their file name
const ALIAS = { '/about-history': '/about/history', '/about-leadership': '/about/leadership', '/philnautical-onboard-training': '/philnautical/onboard-training' };

// ── the pages that can be linked ── key: [address, small label]
const TARGET = {
  college: ['/college/', 'College'], programs: ['/college/programs', 'College'], admissions: ['/college/admissions', 'College'], colleges: ['/college/colleges', 'College'],
  studentLife: ['/college/student-life', 'College'], research: ['/college/research', 'College'], calendar: ['/college/calendar', 'College'], directory: ['/college/directory', 'College'], news: ['/college/blog/', 'College'],
  shs: ['/shs/', 'Senior High School'], strands: ['/shs/strands', 'Senior High School'], shsAdmissions: ['/shs/admissions', 'Senior High School'], shsLife: ['/shs/student-life', 'Senior High School'], shsCalendar: ['/shs/calendar', 'Senior High School'], shsDirectory: ['/shs/directory', 'Senior High School'],
  training: ['/training/', 'Training Center'], courses: ['/training/maritime-courses', 'Training Center'], assessment: ['/training/assessment', 'Training Center'], review: ['/training/review-app', 'Training Center'],
  onboard: ['/philnautical/onboard-training', 'PNSC'], pnsc: ['/philnautical', 'PNSC'],
  about: ['/about', 'About PNTC'], history: ['/about/history', 'About PNTC'], leadership: ['/about/leadership', 'About PNTC'], careers: ['/careers', 'Careers'],
};

// ── which pages each page links to ── (file in dist, then targets, strongest first)
const PLAN = {
  // hubs: down to the money pages, and across
  'index.html': 'programs admissions strands shsAdmissions courses assessment',
  'college/index.html': 'programs admissions colleges calendar strands onboard',
  'shs/index.html': 'strands shsAdmissions shsCalendar shsLife programs admissions',
  'training/index.html': 'courses assessment review onboard programs careers',
  // money pages: the next step, and the page before it
  'college/programs.html': 'admissions colleges studentLife onboard strands calendar',
  'college/admissions.html': 'programs colleges calendar directory shsAdmissions studentLife',
  'shs/strands.html': 'shsAdmissions programs shsLife shsCalendar courses shs',
  'shs/admissions.html': 'strands shsCalendar shsDirectory shsLife programs shs',
  'training/maritime-courses.html': 'assessment review training onboard programs careers',
  'training/assessment.html': 'courses review training',
  'training/review-app.html': 'courses assessment training',
  // spokes: up to their money pages and hub
  'college/colleges.html': 'programs admissions studentLife',
  'college/student-life.html': 'programs admissions news',
  'college/research.html': 'programs colleges admissions',
  'college/calendar.html': 'admissions programs directory',
  'college/directory.html': 'admissions programs calendar',
  'college/merchandise.html': 'programs studentLife news',
  'college/resources.html': 'programs admissions calendar',
  'college/scholarships.html': 'admissions programs directory',
  'college/blog/index.html': 'programs admissions studentLife',
  'shs/student-life.html': 'strands shsAdmissions shsCalendar',
  'shs/calendar.html': 'shsAdmissions strands shsDirectory',
  'shs/directory.html': 'shsAdmissions strands shsCalendar',
  'shs/resources.html': 'strands shsAdmissions shsCalendar',
  'shs/scholarships.html': 'shsAdmissions strands shsDirectory',
  'shs/blog/index.html': 'strands shsAdmissions shsLife',
  'training/corporate.html': 'courses assessment training',
  'training/tesda.html': 'courses assessment training',
  'about.html': 'programs strands courses history leadership careers',
  'about-history.html': 'programs strands courses',
  'about-leadership.html': 'colleges training careers',
  'careers.html': 'about leadership colleges',
  'philnautical.html': 'onboard programs courses',
  'philnautical-onboard-training.html': 'programs courses admissions',
};
const JOB_PLAN = 'careers about studentLife';
const POST_PLAN = { college: ['admissions'], shs: ['shsAdmissions', 'strands'], training: ['courses', 'review'] };
// pages whose running text gets links, besides blog posts
const STORY = ['about.html', 'about-history.html', 'philnautical.html', 'philnautical-onboard-training.html', 'college/student-life.html', 'college/research.html', 'college/colleges.html'];

const PAGES = {};      // address -> { file, rel, h, noindex }
let TEXT = '', PROGRAMS = [];
const slot = k => ((TEXT.match(new RegExp('<!--c:' + k.replace(/\./g, '\\.') + '-->([\\s\\S]*?)<!--/c-->')) || [])[1] || '').trim();

const card = (url, label, title, desc) => `<a class="rl-card" href="${url}"><span class="rl-tag">${label}</span><strong class="rl-t">${title}</strong>${desc ? `<span class="rl-d">${desc}</span>` : ''}<span class="rl-go" aria-hidden="true">&rarr;</span></a>`;
function targetCard(key, self) {
  const t = TARGET[key];
  if (!t || t[0] === self || !PAGES[t[0]] || PAGES[t[0]].noindex) return '';
  const title = slot(`links.${key}.title`);
  return title ? card(t[0], t[1], title, slot(`links.${key}.desc`)) : '';
}

const CSS = `<style id="rl-css">
.rl{background:#F5F5FA;padding:clamp(2.6rem,5vw,4.2rem) clamp(1.25rem,4vw,3rem);font-family:Montserrat,system-ui,sans-serif}
.rl-in{max-width:1180px;margin:0 auto}
.rl-h{font:800 clamp(1.3rem,2.4vw,1.75rem)/1.2 Montserrat,system-ui,sans-serif;color:var(--rl-navy,#1C1650);margin:0 0 1.4rem;letter-spacing:0;text-transform:none}
.rl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:1rem}
.rl-card{position:relative;display:flex;flex-direction:column;gap:.4rem;background:#fff;border:1px solid rgba(28,22,80,.1);border-radius:16px;padding:1.25rem 3.2rem 1.25rem 1.3rem;text-decoration:none!important;color:var(--rl-navy,#1C1650);transition:border-color .2s,transform .2s,box-shadow .2s}
.rl-card:hover{border-color:var(--rl-gold,#F3CF33);transform:translateY(-2px);box-shadow:0 10px 26px rgba(28,22,80,.09)}
.rl-card:focus-visible{outline:3px solid var(--rl-gold,#F3CF33);outline-offset:2px}
.rl-tag{font-size:.66rem;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:rgba(28,22,80,.62)}
.rl-t{font-size:1rem;font-weight:700;line-height:1.35}
.rl-d{font-size:.86rem;line-height:1.6;font-weight:400;color:rgba(28,22,80,.74)}
.rl-go{position:absolute;right:1.2rem;top:50%;transform:translateY(-50%);width:1.7rem;height:1.7rem;border-radius:50%;display:grid;place-items:center;background:var(--rl-gold,#F3CF33);color:#1C1650;font-size:.9rem;line-height:1}
.pntc-sub-eyebrow a,.pntc-sub-eyebrow a:visited{color:inherit;text-decoration:none}.pntc-sub-eyebrow a:hover{text-decoration:underline}.pntc-sub-eyebrow .bc{opacity:.6;margin:0 .5em}
a.il,a.il:visited{color:inherit;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}a.il:hover{text-decoration-thickness:2px}
@media (prefers-reduced-motion:reduce){.rl-card{transition:none}.rl-card:hover{transform:none}}
</style>`;

function section(cards, heading, shs) {
  cards = cards.filter(Boolean);
  if (!cards.length) return '';
  return `<aside class="rl" aria-label="${strip(heading)}"${shs ? ' style="--rl-navy:#181D71;--rl-gold:#FFCC00"' : ''}><div class="rl-in"><h2 class="rl-h">${heading}</h2><div class="rl-grid">${cards.join('')}</div></div></aside>\n`;
}
function place(h, html) {
  for (const mark of ['<!--site-footer-->', '<footer']) { const i = h.lastIndexOf(mark); if (i > 0) return h.slice(0, i) + html + h.slice(i); }
  return h;
}

// ── links inside running text ──
function phrases() {
  const p = PROGRAMS.map(x => ({ re: new RegExp(`(?:Bachelor of Science in|BS(?: in)?)\\s+${x.short}(?: \\(${x.code}\\))?|\\b${x.short}\\b`), url: `/college/programs#prog-${x.id}` }));
  return [...p,
    { re: /\b(?:shipboard training|on board training|onboard training)\b/i, url: '/philnautical/onboard-training' },
    { re: /\bMV Aman Sinaya\b/, url: '/philnautical' },
    { re: /\bSTCW(?: (?:courses|training))?\b/, url: '/training/maritime-courses' },
    { re: /\bMaritime Training and Assessment Center\b/, url: '/training/' },
    { re: /\bSenior High School\b/i, url: '/shs/strands' },
  ];
}
function linkText(html, self, max) {
  const todo = phrases().filter(p => p.url.split('#')[0] !== self && PAGES[p.url.split('#')[0]] && !PAGES[p.url.split('#')[0]].noindex);
  let made = 0, inP = 0, blocked = 0;
  const BLOCK = /^(a|button|h[1-6]|script|style|svg|nav|footer|header|form|label|aside|summary)$/;
  return html.split(/(<!--[\s\S]*?-->|<[^>]+>)/).map(tok => {
    if (tok.startsWith('<')) {
      const m = tok.match(/^<(\/?)([a-z0-9]+)/i);
      if (m && !/\/>$/.test(tok)) {
        const n = m[2].toLowerCase(), d = m[1] ? -1 : 1;
        if (BLOCK.test(n)) blocked = Math.max(0, blocked + d);
        if (n === 'p' || n === 'li') inP = Math.max(0, inP + d);
      }
      return tok;
    }
    if (!inP || blocked || made >= max || !tok.trim()) return tok;
    // the earliest match first, each address once
    let out = '', rest = tok;
    while (made < max) {
      let best = null;
      for (const p of todo) { const m = p.re.exec(rest); if (m && (!best || m.index < best.m.index)) best = { p, m }; }
      if (!best) break;
      todo.splice(todo.indexOf(best.p), 1);
      made++;
      const { m, p } = best;
      out += rest.slice(0, m.index) + `<a class="il" href="${p.url}">${m[0]}</a>`;
      rest = rest.slice(m.index + m[0].length);
    }
    return out + rest;
  }).join('');
}

// ── breadcrumb in the label above the heading ──
function breadcrumb(h, url) {
  const hub = url.startsWith('/college/') ? ['/college/'] : url.startsWith('/shs/') ? ['/shs/'] : url.startsWith('/training/') ? ['/training/'] : url.startsWith('/about/') ? ['/about'] : url.startsWith('/careers/') ? ['/careers'] : null;
  return h.replace(/(<p class="pntc-sub-eyebrow">)([\s\S]*?)(<\/p>)/, (m, a, label, z) => /<a /.test(label) ? m
    : a + '<a href="/">PNTC</a>' + (hub ? `<span class="bc" aria-hidden="true">/</span><a href="${hub[0]}">${label}</a>` : label.trim() === 'PNTC' ? '' : `<span class="bc" aria-hidden="true">/</span>${label}`) + z);
}

// ── the top menu in the page itself ──
function topMenu(h) {
  const area = (h.match(/<script[^>]*global-nav\.js"[^>]*data-area="([^"]*)"/) || [])[1];
  if (area === undefined || h.includes('id="pntc-gnav"')) return h;
  const js = read(`${DIST}/global-nav.js`);
  const its = [...js.matchAll(/\{ id: '(\w+)',\s*label: '([^']+)',\s*href: '([^']+)' \}/g)];
  if (!its.length) return h;
  const nav = `<nav id="pntc-gnav" aria-label="PNTC network"><a class="gn-brand${area === 'home' ? ' active' : ''}" href="/" aria-label="PNTC home"><img src="/PNTC%20Crest.png" alt="PNTC Colleges crest"></a><ul class="gn-list">${its.map(m => `<li><a href="${m[3]}"${m[1] === area ? ' class="active" aria-current="page"' : ''}>${m[2].replace('&', '&amp;')}</a></li>`).join('')}</ul></nav>`;
  return h.replace(/<body[^>]*>/, m => m + '\n' + nav);
}

// ── every link straight to its final address ──
function finalAddress(p) {
  let q = p.replace(/\/index(\.html)?$/, '/').replace(/\.html$/, '');
  if (q.startsWith('/maritime/')) q = '/training/' + q.slice(10);
  if (q === '/maritime') q = '/training/';
  if (ALIAS[q]) q = ALIAS[q];
  if (PAGES[q]) return q;
  if (PAGES[q + '/']) return q + '/';
  if (q !== '/' && PAGES[q.replace(/\/$/, '')]) return q.replace(/\/$/, '');
  return null;
}
function fixLinks(h, url) {
  // the part between script tags is left alone
  return h.split(/(<script[\s\S]*?<\/script>)/).map((part, i) => i % 2 ? part : part.replace(/(<a\b[^>]*\shref=")([^"]*)(")/g, (m, a, href, z) => {
    if (!href || /^(#|mailto:|tel:|javascript:|data:)/i.test(href)) return m;
    let u; try { u = new URL(href.replace(/&amp;/g, '&'), SITE + url); } catch { return m; }
    if (!/^(www\.)?pntc\.edu\.ph$/.test(u.hostname)) return m;
    const to = finalAddress(decodeURIComponent(u.pathname));
    return to ? a + (to + u.search + u.hash).replace(/&/g, '&amp;') + z : m;
  })).join('');
}

function apply() {
  TEXT = read(path.join(ROOT, 'content/related-links.html'));
  const prog = read(`${DIST}/college/programs.html`);
  PROGRAMS = [...prog.matchAll(/<!--c:college\.prog\.(\w+)\.name-->([\s\S]*?)<!--\/c-->/g)].map(m => ({ id: m[1], name: strip(m[2]), short: strip(m[2]).replace(/^BS /, ''), code: strip(((prog.split(`id="prog-${m[1]}"`)[1] || '').match(/class="pd-abbr">([^<]*)</) || [])[1]) }));
  for (const file of walk(DIST)) {
    const rel = path.relative(DIST, file).split(path.sep).join('/');
    if (/^(admin|aman-sinaya)\//.test(rel)) continue;
    const raw = '/' + rel.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '');
    const h = read(file);
    PAGES[ALIAS[raw] || raw] = { file, rel, h, noindex: /<meta[^>]+name="robots"[^>]+noindex/i.test(h) };
  }
  const isPost = p => /\/blog\//.test(p.rel) && !/\/index\.html$/.test(p.rel);
  const h1 = p => strip((p.h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1]);
  const category = p => strip((p.h.match(/class="post-eyebrow">([\s\S]*?)<\/div>/) || [])[1]);
  // posts in the order of their list page, newest first, only at their official address
  const order = Object.values(PAGES).filter(p => /\/blog\/index\.html$/.test(p.rel)).map(p => p.h).join('');
  const posts = Object.entries(PAGES).filter(([u, p]) => isPost(p) && p.h.includes(`rel="canonical" href="${SITE}${u}"`))
    .sort((a, b) => order.indexOf(a[0].split('/').pop()) - order.indexOf(b[0].split('/').pop()));
  let links = 0, n = 0;
  for (const [url, p] of Object.entries(PAGES)) {
    try {
      let h = p.h;
      const area = p.rel.split('/')[0], shs = area === 'shs';
      if (p.rel === 'careers-apply.html') { /* a form window, no related links */
      } else if (isPost(p)) {
        const at = h.indexOf('<article class="post-wrap">'), end = h.indexOf('</article>', at);
        if (at > 0 && end > at) {
          const body = h.slice(at, end), words = strip(h.slice(h.indexOf('<h1'), end));
          const about = PROGRAMS.filter(x => words.includes(x.short)).slice(0, 2);
          h = h.slice(0, at) + linkText(body, url, 5) + h.slice(end);
          const top = about.length
            ? about.map(x => card(`/college/programs#prog-${x.id}`, 'College', x.name, slot('links.program.desc')))
            : [targetCard('programs', url)];
          const cat = category(p), others = posts.filter(([u]) => u !== url && !h.includes(`rel="canonical" href="${SITE}${u}"`));
          const same = others.filter(([, q]) => category(q) === cat), pick = [...same, ...others.filter(x => !same.includes(x))].slice(0, 3);
          h = place(h, section([...top, ...(POST_PLAN[area] || []).map(k => targetCard(k, url)), targetCard('studentLife', url)], slot('links.heading.post') || slot('links.heading'), shs)
            + section(pick.map(([u, q]) => card(u, category(q) || 'News', h1(q))), slot('links.heading.news'), shs));
        }
      } else {
        const keys = p.rel.startsWith('careers/') ? JOB_PLAN : PLAN[p.rel] || '';
        if (STORY.includes(p.rel)) h = linkText(h, url, 4);
        h = place(h, section(keys.split(' ').map(k => targetCard(k, url)), slot('links.heading'), shs));
      }
      h = fixLinks(topMenu(breadcrumb(h, url)), url);
      // images and other files are relative to the folder, so only links were touched
      if (!h.includes('id="rl-css"')) h = h.replace('</head>', () => CSS + '\n</head>');
      if (h !== p.h) { fs.writeFileSync(p.file, h); n++; links += (h.match(/class="(rl-card|il)"/g) || []).length; }
    } catch (e) { console.warn('internal links skipped on', p.rel, e.message); }
  }
  console.log(`internal links: ${links} added on ${n} pages`);
}

// permanent redirects from every other way to write a page address to its official address
function addressRules() {
  const out = [];
  for (const u of Object.keys(PAGES)) {
    if (u === '/') { out.push('/index.html  /  301', '/index  /  301'); continue; }
    if (u.endsWith('/')) out.push(`${u.slice(0, -1)}  ${u}  301`, `${u}index.html  ${u}  301`, `${u}index  ${u}  301`);
    else out.push(`${u}.html  ${u}  301`, `${u}/  ${u}  301`);
  }
  for (const [from, to] of Object.entries(ALIAS)) out.push(`${from}  ${to}  301`, `${from}.html  ${to}  301`);
  return out;
}

module.exports = { apply, addressRules };
