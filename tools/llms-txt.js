// Writes llms.txt (https://llmstxt.org), the plain text guide to the site for AI assistants such as ChatGPT,
// Claude and Perplexity. Page names and descriptions, contacts, programs, strands, training courses and blog posts
// are all read from the pages and content files, so the guide follows the admin on every deploy.
// Pages marked noindex are left out.
// Used by tools/build-cloudflare.js. To preview it:  node tools/llms-txt.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const MAIN = 'PNTC Main Landing Page', COL = 'PNTC Colleges', SHS = 'SHS', MTC = 'PNTC Maritime Training and Assessment Center';

const read = f => fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '';
const ENT = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', middot: '·', ntilde: 'ñ', rarr: '' };
const text = s => String(s || '').replace(/<[^>]*>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
  .replace(/&(\w+);/g, (m, n) => n in ENT ? ENT[n] : m).replace(/\s+/g, ' ').trim();
const first = (h, r) => text((h.match(r) || [])[1]);
// a long blog summary is cut at the end of a sentence, so each page stays on one short line
const brief = s => s.length <= 260 ? s : (s.match(/^.{60,260}[.!?](?=\s)/) || [s.slice(0, 257).replace(/\s\S*$/, '') + '...'])[0];

function page(file) {
  const h = read(file);
  if (!h || /<meta[^>]+name="robots"[^>]+noindex/i.test(h)) return null;
  const url = first(h, /<link rel="canonical" href="([^"]+)"/), title = first(h, /<title>([\s\S]*?)<\/title>/);
  return url && title ? { url, title, desc: brief(first(h, /<meta name="description" content="([^"]*)"/)) } : null;
}
const slot = (file, key) => first(read(file), new RegExp('<!--c:' + key.replace(/\./g, '\\.') + '-->([\\s\\S]*?)<!--/c-->'));
const headings = file => [...read(file).matchAll(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/g)].map(m => text(m[1]));

const link = (p, name) => p && `- [${(name || p.title).replace(/[[\]]/g, '')}](${p.url})${p.desc ? ': ' + p.desc : ''}`;
const list = (dir, files) => files.map(([f, name]) => link(page(`${dir}/${f}.html`), name)).filter(Boolean);
const bullets = a => a.map(x => '- ' + x);

// blog posts, each once (a post shared by two sites has one official address), in the sitemap's order, newest first
function posts() {
  const seen = new Map();
  const order = [...read(`${MAIN}/sitemap.xml`).matchAll(/<loc>([^<]+)</g)].map(m => m[1].trim());
  const place = p => { const i = order.indexOf(p.url); return i < 0 ? Infinity : i; };
  for (const dir of [COL, SHS, MTC]) {
    const d = path.join(ROOT, dir, 'blog');
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d)) {
      if (!f.endsWith('.html') || f === 'index.html') continue;
      const p = page(`${dir}/blog/${f}`);
      if (!p || seen.has(p.url)) continue;
      p.title = p.title.replace(/\s*\|\s*PNTC[^|]*$/, '');
      seen.set(p.url, p);
    }
  }
  return [...seen.values()].sort((a, b) => (place(a) > place(b)) - (place(a) < place(b))).slice(0, 25).map(p => link(p));
}

function contact(title, dir, area, extra = []) {
  const g = k => slot(`${dir}/index.html`, `footer.${area}.${k}`);
  const rows = [['Address', g('addr')], ['Phone', g('phone')], ['Email', g('email')], ['Hours', g('hours')], ...extra].filter(r => r[1]);
  return ['', `### ${title}`, '', ...rows.map(([a, b]) => `- ${a}: ${b}`)];
}

function build() {
  const out = [];
  const add = (title, lines) => { if (lines.length) out.push('', `## ${title}`, '', ...lines); };

  const summary = slot(`${MAIN}/index.html`, 'main.hero.sub') || (page(`${MAIN}/index.html`) || {}).desc;
  out.push('# PNTC Colleges, Inc.', '', `> ${summary}`);
  out.push('', 'This is the official website of PNTC Colleges, also known as PNTC and formerly the Philippine Nautical and Technological College. The College is at /college/, the Senior High School is at /shs/, and the Maritime Training and Assessment Center is at /training/. Schedules, fees and requirements may change, so please confirm them with the office concerned.');

  add('About PNTC', list(MAIN, [['index', 'PNTC Colleges home'], ['about', 'About, vision and mission'], ['about-history', 'History'], ['about-leadership', 'Leadership'], ['philnautical', 'PhilNautical Shipping Corporation'], ['philnautical-onboard-training', 'On Board Training Program'], ['careers', 'Careers']]));
  add('College', list(COL, [['index', 'College home'], ['programs', 'Academic programs'], ['colleges', 'Our colleges'], ['admissions', 'College admissions'], ['scholarships', 'Scholarships'], ['calendar', 'Academic calendar'], ['student-life', 'Student life and facilities'], ['research', 'Research and recognition'], ['directory', 'Office directory'], ['resources', 'Student resources'], ['merchandise', 'Merchandise']]));
  add('Senior High School', list(SHS, [['index', 'Senior High School home'], ['strands', 'Strands'], ['admissions', 'Senior High School admissions'], ['scholarships', 'Scholarships'], ['calendar', 'Academic calendar'], ['student-life', 'Student life'], ['directory', 'Office directory'], ['resources', 'Student resources']]));
  add('Maritime Training and Assessment Center', list(MTC, [['index', 'Training Center home'], ['maritime-courses', 'Maritime training courses'], ['assessment', 'Assessment'], ['tesda', 'TESDA courses'], ['corporate', 'Corporate training'], ['review-app', 'PNTC Maritime Review App']]));

  add('Degree Programs', bullets(headings(`${COL}/programs.html`).filter(x => /^BS /.test(x)).map(x => x.replace(/^BS /, 'Bachelor of Science in '))));

  const sh = headings(`${SHS}/strands.html`);
  const a = sh.indexOf('Academic Track'), t = sh.indexOf('Technical-Professional Track'), end = sh.findIndex(x => /^Start Your Journey/.test(x));
  if (a >= 0 && t > a && end > t) add('Senior High School Strands', [
    '### Academic Track', '', ...bullets(sh.slice(a + 1, t)), '', '### Technical-Professional Track', '', ...bullets(sh.slice(t + 1, end))]);

  let courses = null;
  try { courses = JSON.parse(read('content/training-courses.json')); } catch (e) { console.warn('llms.txt: training courses not read,', e.message); }
  if (courses && courses.groups) add('Maritime Training Courses', courses.groups.flatMap((g, i) => [
    ...(i ? [''] : []), `### ${text(g.title)}`, '',
    ...(g.sections || []).flatMap(s => (s.courses || []).map(c =>
      `- ${text(c.name)}${c.code ? ` (${text(c.code)})` : ''}${c.days ? `, ${text(c.days)} ${String(c.days) === '1' ? 'day' : 'days'}` : ''}`))]));

  const cro = [1, 2, 3, 4].map(n => slot(`${MTC}/index.html`, `footer.training.cro${n}`)).filter(Boolean).join(', ');
  const c = [...contact('College, Dasmariñas, Cavite', COL, 'college'), ...contact('Senior High School, Dasmariñas, Cavite', SHS, 'shs'),
    ...contact('Maritime Training and Assessment Center, Intramuros, Manila', MTC, 'training', [['Client Relations Officers', cro]])];
  add('Contact', c.slice(1));

  add('News', [...list(COL, [['blog/index', 'All College news']]), ...list(SHS, [['blog/index', 'All Senior High School news']]), ...posts()]);
  add('Optional', ['- [Sitemap](https://www.pntc.edu.ph/sitemap.xml): Every page of the website']);
  return out.join('\n') + '\n';
}

module.exports = { build };
if (require.main === module) process.stdout.write(build());
