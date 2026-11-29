// Structured data (schema.org JSON-LD) for every public page, written into dist/ at build time.
// Everything is read from the pages and content files themselves (contacts from the footers, programs, strands,
// courses, job openings, merchandise, blog posts), so what search engines and AI assistants read always matches what
// visitors see and follows the admin on every deploy. Nothing is assumed. A fact that is not on the site is left out.
// It also gives blog pages the share tags (Open Graph) they lacked, makes one page per job opening for Google Jobs,
// and completes the sitemap. Used by tools/build-cloudflare.js.   Check:  node tools/build-cloudflare.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://www.pntc.edu.ph';
const ID = { org: SITE + '/#organization', web: SITE + '/#website', college: SITE + '/college/#college', shs: SITE + '/shs/#shs', training: SITE + '/training/#mtc' };
const LOGO = SITE + '/PNTC%20Crest.png';
const SHARE = SITE + '/share-preview.jpg';

// ── reading helpers ──
const read = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
const ENT = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', middot: '·', ntilde: 'ñ', rarr: '', larr: '', times: '', rsquo: '’', ldquo: '“', rdquo: '”' };
const decode = s => String(s || '')
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
  .replace(/&(\w+);/g, (m, n) => n in ENT ? ENT[n] : m);
const text = s => decode(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const attr = s => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const first = (h, r) => text((h.match(r) || [])[1]);
const slotRaw = (h, key) => (h.match(new RegExp('<!--c:' + key.replace(/\./g, '\\.') + '-->([\\s\\S]*?)<!--/c-->')) || [])[1] || '';
const slot = (h, key) => text(slotRaw(h, key));
const items = html => [...String(html).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(m => text(m[1])).filter(Boolean);
const brief = (s, n = 260) => s.length <= n ? s : (s.match(new RegExp('^.{60,' + n + '}[.!?](?=\\s)')) || [s.slice(0, n - 3).replace(/\s\S*$/, '') + '...'])[0];
const abs = (src, base) => { try { return new URL(decode(src), base).href; } catch { return undefined; } };
// drops empty values so the output holds only known facts
const clean = o => {
  if (Array.isArray(o)) { const a = o.map(clean).filter(x => x !== undefined); return a.length ? a : undefined; }
  if (o && typeof o === 'object') {
    const e = Object.entries(o).map(([k, v]) => [k, clean(v)]).filter(([, v]) => v !== undefined);
    return e.length ? Object.fromEntries(e) : undefined;
  }
  return o === '' || o === null || o === undefined ? undefined : o;
};

// ── the school: contacts come from the page footers ──
function phone(s) {
  const d = String(s || '').replace(/\D/g, '');
  if (!d) return undefined;
  return '+' + (d.startsWith('63') ? d : '63' + d.replace(/^0/, ''));
}
const PLACES = [[/dasmari/i, 'Dasmariñas', 'Cavite'], [/intramuros|manila/i, 'Manila', 'Metro Manila'], [/tanza/i, 'Tanza', 'Cavite']];
function address(s) {
  if (!s) return undefined;
  const p = PLACES.find(([r]) => r.test(s));
  if (!p) return { '@type': 'PostalAddress', streetAddress: s, addressCountry: 'PH' };
  const street = s.split(/,\s*(?=Dasmari|Manila|Tanza)/i)[0];
  return { '@type': 'PostalAddress', streetAddress: street, addressLocality: p[1], addressRegion: p[2], postalCode: (s.match(/\b\d{4}\b/) || [])[0], addressCountry: 'PH' };
}
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function hours(s) {
  const m = String(s || '').match(/(\w+day) to (\w+day),\s*(\d+):(\d+)\s*(AM|PM) to (\d+):(\d+)\s*(AM|PM)/i);
  if (!m) return undefined;
  const a = DAYS.indexOf(m[1]), b = DAYS.indexOf(m[2]);
  if (a < 0 || b < a) return undefined;
  const t = (h, n, ap) => String(+h % 12 + (/pm/i.test(ap) ? 12 : 0)).padStart(2, '0') + ':' + n;
  return { '@type': 'OpeningHoursSpecification', dayOfWeek: DAYS.slice(a, b + 1), opens: t(m[3], m[4], m[5]), closes: t(m[6], m[7], m[8]) };
}
const noScripts = h => h.replace(/<script[\s\S]*?<\/script>/g, '');
function socials(h) {
  return [...new Set([...noScripts(h).matchAll(/href="(https?:\/\/(?:www\.)?(?:facebook|tiktok|youtube|instagram|linkedin|x)\.com\/[^"]+)"/g)].map(m => decode(m[1])))]
    .filter(u => !/\/(sharer|share|shorts|watch)|play\.google/.test(u));
}
// the Google Maps listing behind the map on the page
function mapLink(h, re) {
  for (const m of h.matchAll(/!1s0x[0-9a-f]+(?:%3A|:)(0x[0-9a-f]+)!2s([^!"]+)/gi))
    if (!re || re.test(decodeURIComponent(m[2]))) return 'https://www.google.com/maps?cid=' + BigInt(m[1]).toString();
  return undefined;
}

function school() {
  const main = read(`${DIST}/index.html`), col = read(`${DIST}/college/index.html`), shs = read(`${DIST}/shs/index.html`), mtc = read(`${DIST}/training/index.html`);
  const f = (h, area, k) => slot(h, `footer.${area}.${k}`);
  const colAddr = address(f(col, 'college', 'addr')), mtcAddr = address(f(mtc, 'training', 'addr')), shsAddr = address(f(shs, 'shs', 'addr'));
  const colMap = mapLink(col), mtcMap = mapLink(mtc);
  const ched = { '@type': 'GovernmentOrganization', name: 'Commission on Higher Education', alternateName: 'CHED', url: 'https://ched.gov.ph' };
  const marina = { '@type': 'GovernmentOrganization', name: 'Maritime Industry Authority', alternateName: 'MARINA', url: 'https://marina.gov.ph' };
  const deped = { '@type': 'GovernmentOrganization', name: 'Department of Education', alternateName: 'DepEd', url: 'https://www.deped.gov.ph' };
  const cred = (name, by) => ({ '@type': 'EducationalOccupationalCredential', credentialCategory: name, recognizedBy: by });
  const cro = [1, 2, 3, 4].map(n => f(mtc, 'training', 'cro' + n)).filter(Boolean);
  // credentials are only claimed while the site states them
  const says = (re) => re.test(text(noScripts(main + col + shs + mtc)));
  const collegeCreds = [says(/CHED.recognized/i) && cred('CHED recognized', ched), says(/MARINA.accredited/i) && cred('MARINA accredited', marina), says(/ISO 9001:2015/) && cred('ISO 9001:2015 certified')].filter(Boolean);
  const logo = { '@type': 'ImageObject', '@id': SITE + '/#logo', url: LOGO, contentUrl: LOGO, caption: 'PNTC Colleges, Inc.' };

  const org = {
    '@type': ['EducationalOrganization', 'Organization'], '@id': ID.org, name: 'PNTC Colleges, Inc.', legalName: 'PNTC Colleges, Inc.',
    alternateName: ['PNTC', 'PNTC Colleges', 'Philippine Nautical and Technological College'],
    url: SITE + '/', logo, image: SHARE, foundingDate: '1994', slogan: 'Onward PNTC',
    description: slot(main, 'main.hero.sub') || first(main, /<meta name="description" content="([^"]*)"/),
    address: colAddr, telephone: phone(f(main, 'main', 'phone')), email: f(main, 'main', 'email'),
    contactPoint: [
      { '@type': 'ContactPoint', contactType: 'College admissions', telephone: phone(f(col, 'college', 'phone')), email: f(col, 'college', 'email'), areaServed: 'PH' },
      { '@type': 'ContactPoint', contactType: 'Senior High School admissions', telephone: phone(f(shs, 'shs', 'phone')), email: f(shs, 'shs', 'email'), areaServed: 'PH' },
      { '@type': 'ContactPoint', contactType: 'Maritime training inquiries', telephone: phone(f(mtc, 'training', 'phone')), email: f(mtc, 'training', 'email'), areaServed: 'PH' },
    ],
    location: [
      { '@type': 'Place', name: 'PNTC Colleges, Dasmariñas, Cavite', address: colAddr, hasMap: colMap },
      { '@type': 'Place', name: 'PNTC Maritime Training and Assessment Center, Intramuros, Manila', address: mtcAddr, hasMap: mtcMap },
      { '@type': 'Place', name: 'PNTC Tanza, Cavite', address: { '@type': 'PostalAddress', addressLocality: 'Tanza', addressRegion: 'Cavite', addressCountry: 'PH' } },
    ],
    areaServed: { '@type': 'Country', name: 'Philippines' },
    knowsAbout: ['Maritime education', 'Marine transportation', 'Marine engineering', 'STCW training', 'Seafarer competence assessment', 'Tourism management', 'Criminology', 'Customs administration', 'Office administration', 'Senior high school'],
    hasCredential: collegeCreds, sameAs: socials(main),
    subOrganization: [{ '@id': ID.college }, { '@id': ID.shs }, { '@id': ID.training }],
  };
  const common = (h) => ({ image: abs((h.match(/property="og:image" content="([^"]+)"/) || [])[1] || SHARE, SITE), logo: { '@id': SITE + '/#logo' }, sameAs: socials(h), parentOrganization: { '@id': ID.org } });
  const college = {
    '@type': 'CollegeOrUniversity', '@id': ID.college, name: 'PNTC Colleges Dasmariñas', alternateName: ['PNTC Colleges', 'PNTC College'], url: SITE + '/college/', ...common(col),
    description: f(col, 'college', 'desc'), address: colAddr, telephone: phone(f(col, 'college', 'phone')), email: f(col, 'college', 'email'),
    openingHoursSpecification: hours(f(col, 'college', 'hours')), hasMap: colMap, hasCredential: collegeCreds,
  };
  const high = {
    '@type': 'HighSchool', '@id': ID.shs, name: 'PNTC Colleges Senior High School', alternateName: ['PNTC SHS', 'PNTC Senior High School'], url: SITE + '/shs/', ...common(shs),
    description: first(shs, /<meta name="description" content="([^"]*)"/), address: shsAddr, telephone: phone(f(shs, 'shs', 'phone')), email: f(shs, 'shs', 'email'),
    openingHoursSpecification: hours(f(shs, 'shs', 'hours')), hasMap: colMap, hasCredential: /DepEd.recognized/i.test(shs) ? cred('DepEd recognized', deped) : undefined,
  };
  const center = {
    '@type': 'EducationalOrganization', '@id': ID.training, name: 'PNTC Maritime Training and Assessment Center', alternateName: 'PNTC Maritime Training Center', url: SITE + '/training/', ...common(mtc),
    description: f(mtc, 'training', 'desc'), address: mtcAddr, telephone: phone(f(mtc, 'training', 'phone')), email: f(mtc, 'training', 'email'),
    openingHoursSpecification: hours(f(mtc, 'training', 'hours')), hasMap: mtcMap,
    hasCredential: /MARINA.accredited/i.test(mtc) ? cred('MARINA accredited', marina) : undefined,
    contactPoint: cro.map(n => ({ '@type': 'ContactPoint', contactType: 'Client Relations Officer', telephone: phone(n), email: f(mtc, 'training', 'email'), areaServed: 'PH' })),
  };
  return { org, college, shs: high, training: center, colAddr, mtcAddr };
}

// ── what each page is about ──
const AREA = {
  main: { name: 'Home', url: SITE + '/', id: ID.org }, college: { name: 'College', url: SITE + '/college/', id: ID.college },
  shs: { name: 'Senior High School', url: SITE + '/shs/', id: ID.shs }, training: { name: 'Training Center', url: SITE + '/training/', id: ID.training },
};
const list = (name, url, els) => els.length ? { '@type': 'ItemList', '@id': url + '#list', name, numberOfItems: els.length, itemListElement: els.map((item, i) => ({ '@type': 'ListItem', position: i + 1, ...(item.listUrl ? { name: item.name, url: item.listUrl } : { item }) })) } : null;

function programs(h, url) {
  return list('Degree programs at PNTC Colleges', url, [...h.matchAll(/<!--c:college\.prog\.(\w+)\.name-->/g)].map(m => {
    const k = 'college.prog.' + m[1] + '.', name = slot(h, k + 'name');
    const sec = (h.split(`id="prog-${m[1]}"`)[1] || '').split('</section>')[0], img = (sec.match(/<img[^>]+src="([^"]+)"/) || [])[1];
    const points = items(slotRaw(h, k + 'points')), code = first(sec, /class="pd-abbr">([^<]*)</);
    return {
      '@type': ['Course', 'EducationalOccupationalProgram'], '@id': `${url}#prog-${m[1]}`, url: `${url}#prog-${m[1]}`,
      name: name.replace(/^BS /, 'Bachelor of Science in '), alternateName: [name, code], courseCode: code,
      description: [slot(h, k + 'tagline'), ...points].join(' '), image: img && abs(img, SITE + '/college/'),
      provider: { '@id': ID.college }, inLanguage: 'en', educationalLevel: 'Bachelor’s degree', programType: 'Full degree program',
      educationalCredentialAwarded: { '@type': 'EducationalOccupationalCredential', credentialCategory: 'degree', name: name.replace(/^BS /, 'Bachelor of Science in ') },
      occupationalCategory: items(slotRaw(h, k + 'careers')),
      hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Onsite', location: { '@type': 'Place', name: 'PNTC Colleges Dasmariñas', address: SCHOOL.colAddr } },
    };
  }).filter(p => p.name));
}
function strands(h, url) {
  return list('Senior High School strands at PNTC Colleges', url, [...h.matchAll(/<!--c:shs\.strand\.(\w+)\.name-->/g)].map(m => {
    const k = 'shs.strand.' + m[1] + '.';
    return {
      '@type': ['Course', 'EducationalOccupationalProgram'], '@id': `${url}#strand-${m[1]}`, url: `${url}#strand-${m[1]}`, name: slot(h, k + 'name'),
      courseCode: first((h.split(`id="strand-${m[1]}"`)[1] || '').slice(0, 400), /class="sg-code">([^<]*)</), description: slot(h, k + 'desc'), provider: { '@id': ID.shs }, inLanguage: 'en',
      educationalLevel: 'Senior High School', teaches: items(slotRaw(h, k + 'focus')), occupationalCategory: items(slotRaw(h, k + 'leads')),
    };
  }).filter(p => p.name));
}
function trainings(url, only) {
  let data = {};
  try { data = JSON.parse(read(path.join(ROOT, 'content/training-courses.json'))); } catch { return null; }
  const els = (data.groups || []).filter(g => only ? g.id === only : g.id !== 'assessment').flatMap(g => (g.sections || []).flatMap(s => (s.courses || []).map(c => ({
    '@type': 'Course', '@id': `${url}#${encodeURIComponent(text(c.code || c.name).toLowerCase())}`, url, name: text(c.name) + (c.code ? ` (${text(c.code)})` : ''), courseCode: text(c.code),
    description: `${text(c.name)}${c.days ? `, ${text(c.days)} ${String(c.days) === '1' ? 'day' : 'days'}` : ''}, under ${text(g.title)} (${text(s.title)}) at the PNTC Maritime Training and Assessment Center in Intramuros, Manila.`,
    provider: { '@id': ID.training }, inLanguage: 'en',
    hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Onsite', courseWorkload: /^\d+(\.\d+)?$/.test(String(c.days)) ? `P${c.days}D` : undefined, location: { '@type': 'Place', name: 'PNTC Maritime Training and Assessment Center', address: SCHOOL.mtcAddr } },
  }))));
  return list(only ? 'Maritime practical assessments at PNTC' : 'Maritime training courses at PNTC', url, els);
}
function collegeSteps(h, url) {
  const steps = [];
  for (let n = 1; n < 30; n++) {
    const name = slot(h, `college.adm.step${n}.short`);
    if (!name) break;
    steps.push({ '@type': 'HowToStep', position: n, name, url: `${url}#step-${n}`, text: [slot(h, `college.adm.step${n}.office`), ...items(slotRaw(h, `college.adm.step${n}.tasks`))].filter(Boolean).join('. ').replace(/\.\. /g, '. ') });
  }
  return steps.length ? { '@type': 'HowTo', '@id': url + '#howto', name: 'How to apply and enroll at PNTC Colleges', inLanguage: 'en', step: steps } : null;
}
function shsSteps(h, url) {
  const steps = [...h.matchAll(/class="adm-step-title"[^>]*>([\s\S]*?)<\/h3>\s*<p class="adm-step-desc"[^>]*>([\s\S]*?)<\/p>/g)].map((m, i) => ({ '@type': 'HowToStep', position: i + 1, name: text(m[1]), text: text(m[2]), url }));
  return steps.length ? { '@type': 'HowTo', '@id': url + '#howto', name: 'How to enroll at PNTC Colleges Senior High School', inLanguage: 'en', step: steps } : null;
}
function offices(h) {
  return [...h.matchAll(/class="dir-name">([\s\S]*?)<\/div>([\s\S]*?)(?=class="dir-name">|PNTC_DIRECTORY_END|$)/g)].map(m => {
    const mails = [...m[2].matchAll(/href="mailto:([^"@\s]+@[^"\s]+)"/g)].map(x => decode(x[1]));
    const tels = [...m[2].matchAll(/href="tel:([^"]+)"/g)].map(x => x[1]);
    return (mails.length || tels.length) && { '@type': 'ContactPoint', contactType: text(m[1]), description: first(m[2], /class="dir-desc">([\s\S]*?)<\/p>/), email: mails[0], telephone: tels[0] && phone(tels[0]), areaServed: 'PH' };
  }).filter(Boolean);
}
function people(h, url) {
  return [...h.matchAll(/<!--c:(lead\.[\w.-]+)\.name-->/g)].map(m => ({ '@type': 'Person', '@id': `${url}#${m[1].replace(/^lead\./, '')}`, name: slot(h, m[1] + '.name'), jobTitle: slot(h, m[1] + '.role'), worksFor: { '@id': ID.org } })).filter(p => p.name && p.jobTitle);
}
function products(h, url) {
  const body = noScripts(h);
  return [...body.matchAll(/<article class="mc"[^>]*>/g)].map(m => {
    const g = k => decode((m[0].match(new RegExp('data-' + k + '="([^"]*)"')) || [])[1] || '');
    let views = {}; try { views = JSON.parse(g('views')); } catch { /* no photos listed */ }
    return g('name') && {
      '@type': 'Product', '@id': `${url}#item-${g('id') || encodeURIComponent(g('name'))}`, name: g('name'), category: g('category') || g('cat'), description: g('note'), image: Object.values(views).map(v => abs(v, SITE + '/college/')),
      brand: { '@type': 'Brand', name: 'PNTC' }, size: g('sizes'),
      offers: +g('amount') > 0 ? { '@type': 'Offer', price: +g('amount'), priceCurrency: 'PHP', url, seller: { '@id': ID.college }, itemCondition: 'https://schema.org/NewCondition' } : undefined,
    };
  }).filter(p => p && p.offers);
}
function app(h, url) {
  const play = (h.match(/https:\/\/play\.google\.com\/store\/apps\/details\?id=[\w.]+/) || [])[0];
  return play && { '@type': 'MobileApplication', '@id': url + '#app', name: 'PNTC Maritime Review', operatingSystem: 'Android', applicationCategory: 'EducationalApplication', url, installUrl: play, downloadUrl: play, sameAs: [play], description: first(h, /<meta name="description" content="([^"]*)"/), publisher: { '@id': ID.org }, offers: /Free[\s\S]{0,60}To Start/i.test(text(noScripts(h))) ? { '@type': 'Offer', price: 0, priceCurrency: 'PHP' } : undefined };
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function postDate(h) {
  const m = ((h.match(/class="post-meta">([\s\S]*?)<\/div>/) || [])[1] || '').match(/(\w+) (\d{1,2}), (\d{4})/);
  return m && MONTHS.includes(m[1]) ? `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}T00:00:00+08:00` : undefined;
}
function post(h, page) {
  const body = text((h.match(/<article class="post-wrap">([\s\S]*?)<\/article>/) || [])[1]);
  const img = (h.match(/<img[^>]+src="([^"]+)"[^>]*class="feat-img"/) || [])[1], date = postDate(h);
  const author = first(h, /class="post-meta">\s*<span>([\s\S]*?)<\/span>/);
  return { '@type': 'BlogPosting', '@id': page.url + '#article', mainEntityOfPage: { '@id': page.url + '#webpage' }, url: page.url, headline: first(h, /<h1[^>]*>([\s\S]*?)<\/h1>/), description: page.desc,
    image: img ? abs(img, page.url) : SHARE, datePublished: date, author: { '@type': 'Organization', name: author || 'PNTC Colleges, Inc.', url: SITE + '/', parentOrganization: { '@id': ID.org } }, publisher: { '@id': ID.org },
    articleSection: first(h, /class="post-eyebrow">([\s\S]*?)<\/div>/), keywords: [...h.matchAll(/<span class="tag">([\s\S]*?)<\/span>/g)].map(m => text(m[1])).join(', '), wordCount: body ? body.split(' ').length : undefined, articleBody: body, inLanguage: 'en-PH', isAccessibleForFree: true };
}

// ── job openings: one page each, so Google Jobs can list them ──
const titleCase = s => /[a-z]/.test(s) ? s : s.toLowerCase().replace(/(^|[\s(\-/])([a-zñ])/g, (m, a, b) => a + b.toUpperCase()).replace(/ (And|Of|For|The|In)(?= )/g, w => w.toLowerCase());
const slugOf = j => require('../admin/careers').jobSlug(j);
function jobs() { try { return JSON.parse(read(`${DIST}/careers-jobs.json`)).jobs || []; } catch { return []; } }
function jobDescription(d) {
  const lines = String(d || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const lis = lines.filter(l => /^[-•*]/.test(l)).map(l => `<li>${attr(l.replace(/^[-•*]\s*/, ''))}</li>`).join('');
  return lines.filter(l => !/^[-•*]/.test(l)).map(l => `<p>${attr(l)}</p>`).join('') + (lis && `<ul>${lis}</ul>`);
}
function jobPages() {
  const tpl = read(`${DIST}/careers-apply.html`);
  if (!tpl) return [];
  const made = [];
  for (const j of jobs()) {
    const slug = slugOf(j), url = `${SITE}/careers/${slug}`, name = titleCase(j.title || '');
    if (!name) continue;
    const desc = brief(`${name}, ${j.badgeType || 'Full-Time'}, at PNTC Colleges in ${j.location}. ${String(j.description || '').replace(/\r?\n/g, ' ').replace(/(^|\s)[-•*]\s*/g, '. ').replace(/^[.\s]+/, '').replace(/:\s*\./g, ':').replace(/\s+/g, ' ')}`, 200);
    const title = `${name} | Careers at PNTC Colleges`;
    const visible = `<div class="ap-wrap"><aside><a class="ap-back" href="/careers">&larr; All openings</a><div class="ap-job"><div class="ap-top"><span class="ap-dept">${attr(j.department)}</span><span class="ap-badge">${attr(j.badgeType || 'Full-Time')}</span></div><h2 class="ap-title">${attr(j.title)}</h2><p class="ap-loc"><span>${attr(j.location)}</span></p><p class="ap-desc">${attr(j.description)}</p></div></aside><div class="ap-card"><p class="ap-msg">Loading the application form…</p></div></div>`;
    let h = tpl
      .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${attr(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${attr(desc)}">`)
      .replace(/<meta name="robots"[^>]*>\s*/, '')
      .replace(/<link rel="canonical" href="[^"]*">/, () => `<link rel="canonical" href="${url}">`)
      .replace(/(<meta (?:property="og:url") content=")[^"]*/, (m, a) => a + url)
      .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*/g, (m, a) => a + attr(title))
      .replace(/(<meta (?:property="og:description"|name="twitter:description") content=")[^"]*/g, (m, a) => a + attr(desc))
      .replace(/(<h1 id="ap-h1">)[\s\S]*?(<\/h1>)/, (m, a, b) => a + attr(j.title) + b)
      .replace(/(id="ap-lead">)[\s\S]*?(<\/p>)/, (m, a, b) => a + attr([j.department, j.location].filter(Boolean).join(' · ')) + b)
      .replace(/<div id="ap-root">[\s\S]*?<\/div>/, () => `<div id="ap-root" data-job="${attr(j.id)}">${visible}</div>`);
    fs.mkdirSync(`${DIST}/careers`, { recursive: true });
    fs.writeFileSync(`${DIST}/careers/${slug}.html`, h);
    made.push({ job: j, slug, url, name });
  }
  return made;
}
const JOB_TYPE = { 'Full-Time': 'FULL_TIME', 'Part-Time': 'PART_TIME', Contract: 'CONTRACTOR' };
function jobPosting({ job: j, url, name }) {
  if (!j.posted) return null; // Google needs the date the opening was posted, and it is never guessed
  return { '@type': 'JobPosting', '@id': url + '#job', title: name, description: jobDescription(j.description), datePosted: j.posted, employmentType: JOB_TYPE[j.badgeType], identifier: { '@type': 'PropertyValue', name: 'PNTC Colleges, Inc.', value: j.id }, url, directApply: true, industry: 'Education',
    occupationalCategory: j.department, hiringOrganization: { '@type': 'Organization', '@id': ID.org, name: 'PNTC Colleges, Inc.', sameAs: SITE + '/', logo: LOGO },
    jobLocation: { '@type': 'Place', address: /intramuros|manila/i.test(j.location) ? SCHOOL.mtcAddr : /dasmari/i.test(j.location) ? SCHOOL.colAddr : { '@type': 'PostalAddress', streetAddress: j.location, addressCountry: 'PH' } } };
}

// ── putting a page together ──
let SCHOOL, JOBS;
const areaOf = rel => /^college\//.test(rel) ? 'college' : /^shs\//.test(rel) ? 'shs' : /^training\//.test(rel) ? 'training' : 'main';

function graph(rel, h) {
  const area = areaOf(rel), name = path.basename(rel, '.html'), isBlog = /\/blog\//.test(rel), isPost = isBlog && name !== 'index';
  const url = decode((h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || '');
  if (!url) return null;
  const title = first(h, /<title>([\s\S]*?)<\/title>/), desc = brief(first(h, /<meta name="description" content="([^"]*)"/), 300);
  const page = { url, title, desc };
  const h1 = first(h, /<h1[^>]*>([\s\S]*?)<\/h1>/);
  const job = rel.startsWith('careers/') ? JOBS.find(j => j.slug === name) : null;

  // breadcrumbs
  const crumbs = [['Home', SITE + '/']];
  if (area !== 'main') crumbs.push([AREA[area].name, AREA[area].url]);
  if (isPost) { const home = Object.values(AREA).find(a => a.url !== SITE + '/' && url.startsWith(a.url)) || AREA[area]; crumbs.length = 1; crumbs.push([home.name, home.url], ['News & Blog', home.url + 'blog/']); }
  if (/^https:\/\/www\.pntc\.edu\.ph\/about\//.test(url)) crumbs.push(['About PNTC', SITE + '/about']);
  if (/\/philnautical\//.test(url)) crumbs.push(['PhilNautical Shipping Corporation', SITE + '/philnautical']);
  if (job) crumbs.push(['Careers', SITE + '/careers']);
  if (url !== crumbs[crumbs.length - 1][1]) crumbs.push([job ? job.name : isBlog && !isPost ? 'News & Blog' : h1 || title.split(' | ')[0], url]);

  const type = { about: 'AboutPage', 'about-history': 'AboutPage', 'about-leadership': 'AboutPage', directory: 'ContactPage', programs: 'CollectionPage', strands: 'CollectionPage', colleges: 'CollectionPage', careers: 'CollectionPage', merchandise: 'CollectionPage', 'maritime-courses': 'CollectionPage', research: 'CollectionPage' }[name] || (isBlog && !isPost ? 'CollectionPage' : 'WebPage');
  const img = isPost ? (abs((h.match(/<img[^>]+src="([^"]+)"[^>]*class="feat-img"/) || [])[1], url)) : abs((h.match(/property="og:image" content="([^"]+)"/) || [])[1] || SHARE, SITE);
  const web = { '@type': type, '@id': url + '#webpage', url, name: title, description: desc, inLanguage: 'en-PH', isPartOf: { '@id': ID.web }, about: { '@id': AREA[area].id }, publisher: { '@id': ID.org }, primaryImageOfPage: img ? { '@type': 'ImageObject', url: img } : undefined, breadcrumb: crumbs.length > 1 ? { '@id': url + '#breadcrumb' } : undefined };
  const nodes = [{ '@type': 'WebSite', '@id': ID.web, name: 'PNTC Colleges, Inc.', alternateName: ['PNTC', 'PNTC Colleges'], url: SITE + '/', inLanguage: 'en-PH', publisher: { '@id': ID.org } }, SCHOOL.org];
  const home = rel === 'index.html';
  if (home) nodes.push(SCHOOL.college, SCHOOL.shs, SCHOOL.training);
  else if (area !== 'main') nodes.push({ ...SCHOOL[area] });
  nodes.push(web);
  if (crumbs.length > 1) nodes.push({ '@type': 'BreadcrumbList', '@id': url + '#breadcrumb', itemListElement: crumbs.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })) });

  const main = node => { if (!node) return; nodes.push(node); if (!web.mainEntity) web.mainEntity = { '@id': node['@id'] }; };
  if (rel === 'college/programs.html') main(programs(h, url));
  if (rel === 'shs/strands.html') main(strands(h, url));
  if (rel === 'training/maritime-courses.html') main(trainings(url));
  if (rel === 'training/assessment.html') main(trainings(url, 'assessment'));
  if (rel === 'training/review-app.html') main(app(h, url));
  if (rel === 'college/admissions.html') main(collegeSteps(h, url));
  if (rel === 'shs/admissions.html') main(shsSteps(h, url));
  if (rel === 'college/merchandise.html') { const p = products(h, url); if (p.length) main(list('PNTC merchandise', url, p)); }
  if (rel === 'about-leadership.html') { const p = people(h, url); nodes.push(...p); SCHOOL.people = p; }
  if (name === 'directory' && area !== 'main') { const at = nodes.find(n => n['@id'] === AREA[area].id); if (at) at.contactPoint = [...(at.contactPoint || []), ...offices(h)]; web.mainEntity = { '@id': AREA[area].id }; }
  if (/^about/.test(name) && area === 'main') web.mainEntity = { '@id': ID.org };
  if (rel === 'careers.html') main(list('Job openings at PNTC Colleges', url, JOBS.map(j => ({ name: j.name, listUrl: j.url }))));
  if (rel === 'philnautical.html' || rel === 'philnautical-onboard-training.html') web.about = [{ '@id': ID.org }, { '@type': 'Organization', name: 'PhilNautical Shipping Corporation', alternateName: 'PNSC', url: SITE + '/philnautical' }];
  if (job) main(jobPosting(job));
  if (isPost) main(post(h, page));
  if (isBlog && !isPost) main(list('News and blog posts', url, [...new Map([...h.matchAll(/href="([\w-]+)"[^>]*>/g)].filter(m => fs.existsSync(`${DIST}/${path.dirname(rel)}/${m[1]}.html`) && m[1] !== 'index').map(m => { const ph = read(`${DIST}/${path.dirname(rel)}/${m[1]}.html`); return [m[1], { name: first(ph, /<h1[^>]*>([\s\S]*?)<\/h1>/), listUrl: decode((ph.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || url + m[1]) }]; })).values()]));
  return { page, json: clean({ '@context': 'https://schema.org', '@graph': nodes }), img, isPost, h };
}

// blog pages have no share tags of their own
function shareTags(h, g, area) {
  let out = '', desc = g.page.desc;
  if (!desc && !g.isPost) {
    desc = `News, events, and stories from ${{ college: 'PNTC Colleges in Dasmariñas, Cavite', shs: 'PNTC Colleges Senior High School in Dasmariñas, Cavite', training: 'the PNTC Maritime Training and Assessment Center in Intramuros, Manila' }[area] || 'PNTC Colleges'}.`;
    if (!/<meta name="description"/.test(h)) out += `<meta name="description" content="${attr(desc)}">\n`;
    const w = g.json['@graph'].find(n => /Page$/.test(n['@type'])); if (w) w.description = desc;
  }
  if (!/property="og:title"/.test(h)) {
    const t = attr(g.page.title), d = attr(brief(desc, 200)), im = attr(g.img || SHARE), date = g.isPost && postDate(h);
    out += `<meta property="og:type" content="${g.isPost ? 'article' : 'website'}">\n<meta property="og:site_name" content="PNTC Colleges, Inc.">\n<meta property="og:locale" content="en_PH">\n<meta property="og:title" content="${t}">\n<meta property="og:description" content="${d}">\n<meta property="og:url" content="${attr(g.page.url)}">\n<meta property="og:image" content="${im}">\n`
      + (date ? `<meta property="article:published_time" content="${date}">\n` : '')
      + `<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="${t}">\n<meta name="twitter:description" content="${d}">\n<meta name="twitter:image" content="${im}">\n`;
  }
  return out;
}

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.html$/.test(e.name) ? [path.join(d, e.name)] : []);

function apply() {
  SCHOOL = school();
  JOBS = jobPages();
  const urls = new Set();
  let count = 0;
  for (const file of walk(DIST)) {
    const rel = path.relative(DIST, file).split(path.sep).join('/');
    if (/^(admin|aman-sinaya)\//.test(rel)) continue;
    try {
      let h = read(file);
      const g = graph(rel, h);
      if (!g) continue;
      const tags = shareTags(h, g, areaOf(rel));
      const ld = `<script type="application/ld+json">${JSON.stringify(g.json).replace(/</g, '\\u003c')}</script>\n`;
      // the preview of a job form is not a page of its own
      h = h.replace(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\s*/g, '');
      // long blog summaries had line breaks inside the description
      h = h.replace(/<meta name="description" content="([^"]*)">/, (m, d) => /[\r\n]/.test(d) || d.length > 320 ? `<meta name="description" content="${attr(brief(text(d), 200))}">` : m);
      h = h.replace('</head>', () => tags + ld + '</head>');
      fs.writeFileSync(file, h);
      count++;
      if (!/<meta[^>]+name="robots"[^>]+noindex/i.test(h)) urls.add(g.page.url);
    } catch (e) { console.warn('schema skipped on', rel, e.message); }
  }
  // every page Google may index is in the sitemap, job openings included
  const sm = `${DIST}/sitemap.xml`, xml = read(sm);
  if (xml.includes('</urlset>')) {
    const have = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => decode(m[1].trim())));
    const add = [...urls].filter(u => !have.has(u));
    fs.writeFileSync(sm, xml.replace('</urlset>', add.map(u => `  <url><loc>${attr(u)}</loc></url>\n`).join('') + '</urlset>'));
  }
  console.log(`schema: ${count} pages, ${JOBS.length} job pages`);
}

module.exports = { apply };
