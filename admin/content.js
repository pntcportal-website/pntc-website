// Site Content: the texts on the pages that the admin console can edit.
//
// How it works. Each editable text in a page sits between two comment markers:
//     <!--c:college.hero.sub-->PNTC Colleges Dasmariñas trains ...<!--/c-->
// Links carry a data-c attribute on the tag instead (data-c="college.hero.btn1.href").
// The admin reads the current values straight from the live page, and saving writes them back.
// The pages are the single source of truth, so there is no separate database to keep in sync.
//
// This module is shared by the admin server and by the scripts in /tools, which use
// preserveSlots() so rebuilding a section never throws away something edited in the admin.

const escHtml = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const decode = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const slotRe = key => new RegExp('<!--c:' + reEsc(key) + '-->([\\s\\S]*?)<!--/c-->');
const tagRe = key => new RegExp('<[a-zA-Z][^>]*\\sdata-c="' + reEsc(key) + '"[^>]*>');

function getSlot(html, key) { const m = slotRe(key).exec(html); return m ? m[1] : null; }
function setSlot(html, key, inner) { return html.replace(new RegExp(slotRe(key).source, 'g'), () => `<!--c:${key}-->${inner}<!--/c-->`); }
function getAttr(html, key, attr = 'href') { const t = tagRe(key).exec(html); if (!t) return null; const m = new RegExp('\\s' + attr + '="([^"]*)"').exec(t[0]); return m ? decode(m[1]) : ''; }
function setAttr(html, key, value, attr = 'href') {
  return html.replace(tagRe(key), tag => new RegExp('\\s' + attr + '="[^"]*"').test(tag)
    ? tag.replace(new RegExp('(\\s' + attr + '=")[^"]*(")'), (_, a, b) => a + escHtml(value) + b)
    : tag.replace(/>$/, ` ${attr}="${escHtml(value)}">`));
}

// ── field types ──
// text   one line or a paragraph of plain text
// list   one item per line; "tpl" is the HTML around each item, with {} where the text goes
// href   a link address, stored on the tag that carries data-c
// email  an address shown as text, which also sets the mailto: link on its tag
function readField(html, f) {
  if (f.type === 'href') return getAttr(html, f.key);
  const inner = getSlot(html, f.key);
  if (inner === null) return null;                       // not on this page
  if (f.type === 'list') return (inner.match(/<li[\s\S]*?<\/li>/g) || []).map(decode).join('\n');
  return decode(inner);
}
function writeField(html, f, value) {
  if (value == null) return html;
  if (f.type === 'href') return tagRe(f.key).test(html) ? setAttr(html, f.key, String(value).trim()) : html;
  if (getSlot(html, f.key) === null) return html;
  if (f.type === 'list') {
    const items = String(value).split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    return setSlot(html, f.key, items.map(x => (f.tpl || '<li>{}</li>').replace('{}', () => escHtml(x))).join(''));
  }
  const v = String(value).replace(/\s+/g, ' ').trim();
  // a middle dot between words keeps its non-breaking spaces, so tags like 'Est. 1994 · Tanza' never split around the dot
  html = setSlot(html, f.key, (f.pre || '') + escHtml(v).replace(/ · /g, ' &nbsp;·&nbsp; ') + (f.post || ''));
  if (f.type === 'email' && tagRe(f.key).test(html)) html = setAttr(html, f.key, 'mailto:' + v);
  return html;
}

function readGroup(html, group) { const out = {}; for (const f of group.fields) { const v = readField(html, f); if (v !== null) out[f.key] = v; } return out; }
function writeGroup(html, group, values) { for (const f of group.fields) if (Object.prototype.hasOwnProperty.call(values, f.key)) html = writeField(html, f, values[f.key]); return html; }

// Copy every slot value and data-c link from an older version of a page into a freshly built one.
function preserveSlots(oldHtml, newHtml) {
  newHtml = newHtml.replace(/<!--c:([\w.\-]+)-->[\s\S]*?<!--\/c-->/g, (m, key) => { const old = getSlot(oldHtml, key); return old === null ? m : `<!--c:${key}-->${old}<!--/c-->`; });
  return newHtml.replace(/<[a-zA-Z][^>]*\sdata-c="([\w.\-]+)"[^>]*>/g, (tag, key) => { const old = getAttr(oldHtml, key); return old === null || old === '' ? tag : setAttr(tag, key, old); });
}

// ── what can be edited ──
const T = (key, label, extra) => Object.assign({ key, label, type: 'text' }, extra);
const P = (key, label, extra) => Object.assign({ key, label, type: 'text', long: true }, extra);
const L = (key, label, tpl, extra) => Object.assign({ key, label, type: 'list', tpl }, extra);
const H = (key, label) => ({ key, label, type: 'href', hint: 'A page address such as /college/admissions, or a full https link.' });
const CHECK = '<li><span class="pd-check"><svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="5 12.5 10 17 19 7"/></svg></span><span>{}</span></li>';

const PROGRAMS = [['bsmt', 'BS Marine Transportation'], ['bsmare', 'BS Marine Engineering'], ['bstm', 'BS Tourism Management'], ['bscrim', 'BS Criminology'], ['bscusad', 'BS Customs Administration'], ['bsoa', 'BS Office Administration']];
const VALUES = 6, STEPS = 11;
const STRANDS = [['adsc', 'ADSC', 'academic'], ['adt', 'ADT', 'academic'], ['admare', 'ADMarE', 'academic'], ['admt', 'ADMT', 'academic'], ['aesh', 'AESH', 'academic'], ['astem', 'ASTEM', 'academic'], ['aup', 'AUP', 'academic'], ['tpdm', 'TPDM', 'techpro'], ['tpm', 'TPM', 'techpro']];

const stepFields = n => [
  T(`college.adm.step${n}.short`, `Step ${n}: short name in the overview`),
  T(`college.adm.step${n}.office`, `Step ${n}: office`),
  L(`college.adm.step${n}.tasks`, `Step ${n}: what to do (one per line)`, '<li>{}</li>'),
  T(`college.adm.step${n}.note`, `Step ${n}: note`),
  { key: `college.adm.step${n}.email`, label: `Step ${n}: office email`, type: 'email' },
  T(`college.adm.step${n}.follow`, `Step ${n}: Facebook page to follow`),
];
const strandFields = ([id, code]) => [
  T(`shs.strand.${id}.name`, `${code}: full name`),
  P(`shs.strand.${id}.desc`, `${code}: description`),
  L(`shs.strand.${id}.focus`, `${code}: what you focus on (one per line)`, '<li>{}</li>'),
  L(`shs.strand.${id}.leads`, `${code}: where it leads (one per line)`, '<li>{}</li>'),
];

// ── Leadership page (About > Leadership). Used here for the admin fields and by tools/leadership-page.js for the page.
const LEADERS = [
  { id: 'chairman', role: 'Chairman of the Board', name: 'Atty. Hernani N. Fabia' },
  { id: 'president', role: 'President', name: 'Atty. Francis Lu Fabia' },
  { id: 'vp-admin', role: 'Vice President for Administration', name: 'Atty. Krisha Fabia-Quiazon' },
  { id: 'vp-acad', role: 'Vice President for Academic Affairs', name: 'Dr. Nerissa Flores' },
  { id: 'vp-training', role: 'Vice President for Training', name: 'Jane Romero' },
  { id: 'dean-maritime', role: 'Dean of the College of Maritime Education', name: 'C/E Jeynard Mowler Tan', accent: '#1244B8' },
  { id: 'head-bsmt', role: 'Head, College of Marine Transportation', name: 'C/M Patrick Del Rosario', accent: '#1244B8' },
  { id: 'head-bsmare', role: 'Head, College of Marine Engineering', name: '3/E Jercie Dizon', accent: '#1244B8' },
  { id: 'head-obt', role: 'Head, On Board Training Department', name: 'C/M Adrian Bawag', accent: '#1244B8' },
  { id: 'dean-business', role: 'Dean of the College of Business and Management', name: 'Dr. Zarny Zaragoza', accent: '#3d2f9e' },
  { id: 'dean-crim', role: 'Dean of the College of Criminal Justice', name: 'Dr. Rudy Gahar', accent: '#8a1818' },
  { id: 'principal-shs', role: 'Principal, Senior High School', name: 'Camille Rementilla', accent: '#181D71' },
  { id: 'dean-osa', role: 'Dean of Student Affairs', name: 'Dr. Celso Servas' },
  { id: 'head-gened', role: 'Head of General Education', name: 'Engr. Pamela Bautista' },
  { id: 'head-research', role: 'Head, Research and Development', name: 'Dr. Diana Rose Manaligod' },
  { id: 'head-registrar', role: 'Head, Registrar', name: 'Rachel Vicedo', unit: 'Colleges' },
  { id: 'head-quality', role: 'Head, Quality Assurance', name: 'Raquel Kaye Gannaban', unit: 'PNTC Colleges and Maritime Training Center' },
  { id: 'mgr-college', role: 'Manager, Marketing, Admission and Aid Department', name: 'Jayson Samson', unit: 'College' },
  { id: 'sup-marketing', role: 'Supervisor, Marketing', name: 'Emil Fugoso' },
  { id: 'mgr-mtc', role: 'Manager, Marketing, Admission and Aid Department', name: 'Mariness Uy-Oco', unit: 'Maritime Training Center' },
  { id: 'sup-finance', role: 'Supervisor, Finance', name: 'Genilyn Dela Cruz', unit: 'Colleges' },
  { id: 'sup-hrdm', role: 'Supervisor, HRDM', name: 'Tracy Lord Rodriguez', unit: 'Colleges' },
];

// pages that carry the enrollment popup and the footer social links
const COLLEGE_PAGES = ['admissions.html', 'calendar.html', 'colleges.html', 'directory.html', 'index.html', 'merchandise.html', 'programs.html', 'research.html', 'resources.html', 'scholarships.html', 'student-life.html'];
const SHS_PAGES = ['admissions.html', 'calendar.html', 'directory.html', 'index.html', 'resources.html', 'scholarships.html', 'strands.html', 'student-life.html'];
const MAIN_PAGES = ['index.html', 'about.html', 'about-history.html', 'about-leadership.html', 'careers.html', 'careers-apply.html'].map(f => 'PNTC Main Landing Page/' + f);
const PNSC_PAGES = ['philnautical.html', 'philnautical-onboard-training.html'].map(f => 'PNTC Main Landing Page/' + f);
const TRAINING_PAGES = ['index.html', 'maritime-courses.html', 'assessment.html', 'review-app.html', 'corporate.html', 'tesda.html'].map(f => 'PNTC Maritime Training and Assessment Center/' + f);
const MAIN_SOCIAL_PAGES = ['index.html', 'about.html', 'about-history.html', 'about-leadership.html', 'careers.html', 'careers-apply.html', 'philnautical.html', 'philnautical-onboard-training.html'].map(f => 'PNTC Main Landing Page/' + f);

// the pages that related links can point to (see PLAN in tools/internal-links.js)
const LINKS = [['programs', 'Degree programs in Dasmariñas, Cavite'], ['admissions', 'How to apply to PNTC Colleges'], ['colleges', 'Our colleges and their missions'], ['studentLife', 'Student life and campus facilities'], ['research', 'Research and recognition'], ['calendar', 'College academic calendar'], ['directory', 'College office directory'], ['news', 'PNTC Colleges news and blog'], ['college', 'PNTC Colleges Dasmariñas'], ['strands', 'Senior High School strands'], ['shsAdmissions', 'How to enroll in Senior High School'], ['shsLife', 'Student life in Senior High School'], ['shsCalendar', 'Senior High School academic calendar'], ['shsDirectory', 'Senior High School contact directory'], ['shs', 'PNTC Senior High School'], ['courses', 'STCW and MARINA training courses in Manila'], ['assessment', 'Maritime practical assessments'], ['review', 'PNTC Maritime Review App'], ['training', 'PNTC Maritime Training and Assessment Center'], ['onboard', 'On Board Training Program for cadets'], ['pnsc', 'PhilNautical Shipping Corporation'], ['about', 'About PNTC Colleges'], ['history', 'History of PNTC Colleges'], ['leadership', 'The people who lead PNTC'], ['careers', 'Careers at PNTC Colleges']];

const GROUPS = [
  { id: 'related-links', site: 'All Pages', title: 'Related links', note: 'The cards at the end of every page that lead visitors and search engines to related pages. Each page shows the cards that fit it. Changes appear after the site finishes updating, in about two minutes.', files: ['content/related-links.html'], fields: [
    T('links.heading', 'Heading on pages'), T('links.heading.post', 'Heading on blog posts'), T('links.heading.news', 'Heading above other blog posts'), P('links.program.desc', 'Text under a degree program on blog posts'),
    ...LINKS.flatMap(([k, name]) => [T(`links.${k}.title`, `${name}, card title`), P(`links.${k}.desc`, `${name}, card text`)]),
  ] },
  { id: 'main-hero', site: 'Main Site', title: 'Home page hero', files: ['PNTC Main Landing Page/index.html'], fields: [
    T('main.hero.pill', 'Small tag above the headline'),
    T('main.hero.line1', 'Headline, line 1'), T('main.hero.line2', 'Headline, line 2 (gold)'), T('main.hero.line3', 'Headline, line 3'),
    P('main.hero.sub', 'Description'),
    T('main.hero.btn1', 'First button, text'), H('main.hero.btn1.href', 'First button, link'),
    T('main.hero.btn2', 'Second button, text'), H('main.hero.btn2.href', 'Second button, link'),
    T('main.hero.wall', 'Signature on the photo wall'),
  ] },
  { id: 'main-about', site: 'Main Site', title: 'About page: who we are, vision and mission', files: ['PNTC Main Landing Page/about.html'], fields: [
    T('about.who.eyebrow', 'Small label'),
    T('about.who.mark', 'Heading, underlined words'), T('about.who.rest', 'Heading, rest of the line'),
    P('about.who.p1', 'First paragraph'), P('about.who.p2', 'Second paragraph'),
    ...[1, 2, 3, 4].flatMap(n => [T(`about.stat${n}.n`, `Number box ${n}: big text`), T(`about.stat${n}.l`, `Number box ${n}: label`)]),
    P('about.vision', 'Vision statement'), P('about.mission', 'Mission statement'),
    P('about.values.intro', 'Core Values introduction'),
  ] },
  { id: 'main-history', site: 'Main Site', title: 'History page: timeline', files: ['PNTC Main Landing Page/about-history.html'], fields: [
    T('history.eyebrow', 'Small label'),
    T('history.mark', 'Heading, underlined word'), T('history.rest', 'Heading, rest of the line'),
    ...[1, 2, 3, 4, 5].flatMap(n => [
      T(`history.e${n}.year`, `Chapter ${n}: year`), T(`history.e${n}.title`, `Chapter ${n}: title`), P(`history.e${n}.desc`, `Chapter ${n}: description`),
      L(`history.e${n}.tags`, `Chapter ${n}: small tags (one per line, may be empty)`, '<li>{}</li>'),
    ]),
  ] },
  { id: 'main-leaders', site: 'Main Site', title: 'Leadership page: leaders', files: ['PNTC Main Landing Page/about-leadership.html'], fields: [
    T('lead.eyebrow', 'Small label'), T('lead.mark', 'Heading, underlined words'), T('lead.rest', 'Heading, rest of the line'),
    T('lead.tree1', 'Switch button 1 (Colleges)'), T('lead.tree2', 'Switch button 2 (Training Center)'),
    T('lead.acad', 'Heading of the academics cards'), T('lead.admin', 'Heading of the administration cards'),
   
    ...LEADERS.flatMap(p => [
      T(`lead.${p.id}.name`, `${p.role}${p.unit ? ' (' + p.unit + ')' : ''}: name`), T(`lead.${p.id}.role`, `${p.role}${p.unit ? ' (' + p.unit + ')' : ''}: title`),
      ...(p.unit ? [T(`lead.${p.id}.unit`, `${p.role} (${p.unit}): unit tag`)] : []),
    ]),
  ] },
  { id: 'main-careers', site: 'Main Site', title: 'Careers page: heading and apply band', note: 'Job openings and their application forms are managed in Landing Page, under Careers. Applications arrive in Applications.', files: ['PNTC Main Landing Page/careers.html'], fields: [
    T('careers.eyebrow', 'Small label'), T('careers.mark', 'Heading, underlined word'), T('careers.rest', 'Heading, rest of the line'),
    T('careers.empty', 'Message when no opening matches a search'),
    T('careers.none', 'Message when there are no openings'),
    T('careers.cta.tag', 'Yellow band, small label'), T('careers.cta.title', 'Yellow band, heading'),
    T('careers.email.label', 'Yellow band, first email location'), { key: 'careers.email', label: 'Yellow band, first recruitment email', type: 'email' },
    T('careers.email2.label', 'Yellow band, second email location'), { key: 'careers.email2', label: 'Yellow band, second recruitment email', type: 'email' },
  ] },
  { id: 'pnsc-overview', site: 'PNSC', title: 'PNSC overview page', files: ['PNTC Main Landing Page/philnautical.html'], fields: [
    T('pnsc.hero.tag', 'Hero, small tag'), T('pnsc.hero.line1', 'Hero, headline'), P('pnsc.hero.sub', 'Hero, description'),
    T('pnsc.hero.btn1', 'Hero, first button'), T('pnsc.hero.btn2', 'Hero, second button'),
    T('pnsc.vessel.eyebrow', 'Vessel, small label'), T('pnsc.vessel.title', 'Vessel, heading start'), T('pnsc.vessel.mark', 'Vessel, highlighted name'),
    P('pnsc.vessel.p1', 'Vessel, first paragraph'), P('pnsc.vessel.p2', 'Vessel, second paragraph'),
    T('pnsc.name.eyebrow', 'Name story, small label'), T('pnsc.name.title', 'Name story, heading start'), T('pnsc.name.mark', 'Name story, highlighted words'),
    P('pnsc.name.lead', 'Name story, introduction'), P('pnsc.name.note', 'Name story, yellow note'),
    T('pnsc.band.eyebrow', 'Program band, small label'), T('pnsc.band.title', 'Program band, heading'), P('pnsc.band.text', 'Program band, text'),
    T('pnsc.band.was', 'Program band, former name tag'), T('pnsc.band.btn', 'Program band, button'),
  ] },
  { id: 'pnsc-obt', site: 'PNSC', title: 'On Board Training Program page', files: ['PNTC Main Landing Page/philnautical-onboard-training.html'], fields: [
    T('obt.hero.tag', 'Hero, small tag'), T('obt.hero.line1', 'Hero, headline start'), T('obt.hero.line2', 'Hero, headline in gold'), P('obt.hero.sub', 'Hero, description'),
    T('obt.hero.btn1', 'Hero, first button'), T('obt.hero.btn2', 'Hero, second button'),
    T('obt.about.eyebrow', 'Program, small label'), T('obt.about.title', 'Program, heading start'), T('obt.about.mark', 'Program, highlighted word'), P('obt.about.lead', 'Program, introduction'),
    ...[1, 2, 3, 4].flatMap(n => [T('obt.card' + n + '.title', 'Card ' + n + ', title'), P('obt.card' + n + '.text', 'Card ' + n + ', text')]),
    T('obt.vessel.eyebrow', 'Vessel, small label'), T('obt.vessel.title', 'Vessel, heading start'), T('obt.vessel.mark', 'Vessel, highlighted name'), P('obt.vessel.text', 'Vessel, text'), T('obt.vessel.btn', 'Vessel, button'),
  ] },
  { id: 'college-merch', site: 'Colleges', title: 'Merchandise page: heading and store email', note: 'The items themselves, with their front, side and back photos, are managed in Landing Page, under Merchandise.', files: ['PNTC Colleges/merchandise.html'], fields: [
    T('merch.eyebrow', 'Small label'), T('merch.title', 'Heading, first words'), T('merch.mark', 'Heading, highlighted words'), P('merch.intro', 'Introduction'),
    T('merch.ask', 'Store box, small line'), { key: 'merch.email', label: 'Campus Store email (also used by every Inquire button)', type: 'email' },
    T('merch.none', 'Message when no item is published'),
    P('merch.pay.finance', 'Order form, how to pay at the Finance Office'), P('merch.pay.salary', 'Order form, salary deduction (employees)'),
    P('merch.done', 'Message after an order is placed'),
    T('merch.track.title', 'Track your order, heading'), P('merch.track.intro', 'Track your order, text'),
  ] },
  { id: 'college-hero', site: 'Colleges', title: 'College hero', files: ['PNTC Colleges/index.html'], fields: [
    T('college.hero.pill', 'Small tag above the headline'),
    T('college.hero.mark', 'Headline, highlighted word'), T('college.hero.line1', 'Headline, rest of line 1'), T('college.hero.line2', 'Headline, line 2'),
    P('college.hero.sub', 'Description'), T('college.hero.bold', 'Bold ending of the description'),
    T('college.hero.btn1', 'First button, text'), H('college.hero.btn1.href', 'First button, link'),
    T('college.hero.btn2', 'Second button, text'), H('college.hero.btn2.href', 'Second button, link'),
    T('college.hero.proofn', 'Proof line, number'), T('college.hero.proof', 'Proof line, text'),
  ] },
  { id: 'college-stats', site: 'Colleges', title: 'Yellow numbers band', files: ['PNTC Colleges/index.html'], fields: [
    ...[1, 2, 3, 4, 5].flatMap(n => [T('college.stat' + n + '.n', 'Box ' + n + ': big text'), T('college.stat' + n + '.l', 'Box ' + n + ': label')]),
  ] },
  { id: 'college-values', site: 'Colleges', title: 'What We Stand For', files: ['PNTC Colleges/index.html'],
    fields: Array.from({ length: VALUES }, (_, i) => [T(`college.value${i + 1}.name`, `Value ${i + 1}: name`), P(`college.value${i + 1}.desc`, `Value ${i + 1}: description`)]).flat() },
  { id: 'college-life', site: 'Colleges', title: 'Campus Life photos', note: 'The photos are Campus Life 01.jpg to Campus Life 11.jpg in Images, PNTC Colleges. Upload a photo with the same name to replace one.', files: ['PNTC Colleges/index.html'], fields: [
    T('college.life.eyebrow', 'Small label'), T('college.life.title', 'Heading, first word'), T('college.life.mark', 'Heading, highlighted word'), P('college.life.lead', 'Text under the heading'),
  ] },
  ...PROGRAMS.map(([id, name]) => ({ id: 'college-program-' + id, site: 'Colleges', title: 'Program details: ' + name, files: ['PNTC Colleges/programs.html'], fields: [
    T(`college.prog.${id}.college`, 'College'), T(`college.prog.${id}.name`, 'Program name'), P(`college.prog.${id}.tagline`, 'Tagline'),
    L(`college.prog.${id}.points`, 'Selling points (one per line)', CHECK),
    L(`college.prog.${id}.careers`, 'Career paths (one per line)', '<li>{}</li>'),
    P(`college.prog.${id}.now`, 'Why Now'),
    T(`college.prog.${id}.cta`, 'Button text'), H(`college.prog.${id}.cta.href`, 'Button link'),
  ] })),
  { id: 'college-admissions-intro', site: 'Colleges', title: 'Admissions: heading and phases', files: ['PNTC Colleges/admissions.html'], fields: [
    T('college.adm.eyebrow', 'Small label'), T('college.adm.h1', 'Heading, first part'), T('college.adm.h2', 'Heading, highlighted part'),
    T('college.adm.phase1', 'Phase 1 title'), T('college.adm.phase2', 'Phase 2 title'), T('college.adm.finish', 'Closing line'),
  ] },
  { id: 'college-admissions-phase1', site: 'Colleges', title: 'Admissions: steps 1 to 6', files: ['PNTC Colleges/admissions.html'], fields: [1, 2, 3, 4, 5, 6].map(stepFields).flat() },
  { id: 'college-admissions-phase2', site: 'Colleges', title: 'Admissions: steps 7 to 11', files: ['PNTC Colleges/admissions.html'], fields: [7, 8, 9, 10, 11].map(stepFields).flat() },
  { id: 'directory-facts', site: 'Colleges and SHS', title: 'Directory: hours, address and trunk line', note: 'Saved to both the College and the Senior High School directory pages.',
    files: ['PNTC Colleges/directory.html', 'SHS/directory.html'], fields: [
      T('dir.where', 'Where'), T('dir.hours', 'Office hours'), T('dir.phone', 'Trunk line, as shown'),
      { key: 'dir.phone.href', label: 'Trunk line, number to dial', type: 'href', hint: 'Start with tel: and the country code, for example tel:+63464388835.' },
    ] },
  { id: 'shs-hero', site: 'Senior High School', title: 'SHS hero', files: ['SHS/index.html'], fields: [
    T('shs.hero.tag', 'Small tag above the headline'),
    T('shs.hero.line1', 'Headline, line 1'), T('shs.hero.line2', 'Headline, line 2'), T('shs.hero.line3', 'Headline, line 3 (yellow)'),
    P('shs.hero.desc', 'Description'), T('shs.hero.btn1', 'First button, text'), T('shs.hero.btn2', 'Second button, text'),
  ] },
  { id: 'shs-why', site: 'Senior High School', title: 'SHS home: Why Choose PNTC cards and numbers', files: ['SHS/index.html'], fields: [
    T('shs.ticker1', 'Running strip, first phrase'), T('shs.ticker2', 'Running strip, second phrase'),
    T('shs.why.eyebrow', 'Small label'), T('shs.why.line1', 'Heading, line 1'), T('shs.why.line2', 'Heading, line 2 (green)'), P('shs.why.sub', 'Text under the heading'),
    ...[1, 2, 3, 4, 5, 6].flatMap(n => [T('shs.why' + n + '.title', 'Card ' + n + ': title'), P('shs.why' + n + '.body', 'Card ' + n + ': text')]),
    ...[1, 2, 3, 4].flatMap(n => [T('shs.stat' + n + '.n', 'Number ' + n + ': big text'), T('shs.stat' + n + '.l', 'Number ' + n + ': label')]),
  ] },
  { id: 'shs-strands-academic', site: 'Senior High School', title: 'Strand guide: Academic Track', files: ['SHS/strands.html'],
    fields: [P('shs.track.academic.desc', 'Track description'), ...STRANDS.filter(s => s[2] === 'academic').map(strandFields).flat()] },
  { id: 'shs-strands-techpro', site: 'Senior High School', title: 'Strand guide: Tech-Pro Track', files: ['SHS/strands.html'],
    fields: [P('shs.track.techpro.desc', 'Track description'), ...STRANDS.filter(s => s[2] === 'techpro').map(strandFields).flat()] },
  { id: 'training-hero', site: 'Training Center', title: 'Training Center hero', files: ['PNTC Maritime Training and Assessment Center/index.html'], fields: [
    T('training.hero.pill', 'Small tag above the headline'),
    T('training.hero.line1', 'Headline, line 1 (white)'), T('training.hero.line3', 'Headline, line 2 (gold)'),
    P('training.hero.sub', 'Description'), T('training.hero.bold', 'Bold ending of the description'),
    T('training.hero.btn1', 'First button, text'), H('training.hero.btn1.href', 'First button, link'),
    T('training.hero.btn2', 'Second button, text'), H('training.hero.btn2.href', 'Second button, link'),
    ...[1, 2, 3, 4].flatMap(n => [T('training.stat' + n + '.n', 'Number box ' + n + ': big text'), T('training.stat' + n + '.l', 'Number box ' + n + ': label')]),
  ] },
  { id: 'training-assess', site: 'Training Center', title: 'Assessment page: headings', note: 'The list of assessments and their requirements is edited in Course list.', files: ['PNTC Maritime Training and Assessment Center/assessment.html'], fields: [
    T('training.assess.eyebrow', 'Small label'), T('training.assess.h2a', 'Heading, first word'), T('training.assess.h2b', 'Heading, highlighted word'),
  ] },
  { id: 'training-review', site: 'Training Center', title: 'Review App page', note: 'The Google Play link below is used by every download button on the page. The tutorial plays whatever YouTube link is set below. Images are review-app-*.png and .jpg in Images, Training Center.', files: ['PNTC Maritime Training and Assessment Center/review-app.html'], fields: [
    H('ra.play.href', 'Google Play link (all download buttons)'), H('ra.video.href', 'YouTube tutorial link'),
    T('ra.banner.eyebrow', 'Top banner, small label'), T('ra.banner.title', 'Top banner, page title'), P('ra.banner.lead', 'Top banner, description'),
    T('ra.hero.tag', 'App intro, small tag'), T('ra.hero.line1', 'App intro, headline line 1'), T('ra.hero.line2', 'App intro, headline line 2 (highlighted)'), P('ra.hero.sub', 'App intro, description'),
    T('ra.hero.play.small', 'Hero download button, small text'), T('ra.hero.play.big', 'Hero download button, big text'), T('ra.hero.btn2', 'Hero, video button'),
    ...[1, 2, 3].flatMap(n => [T('ra.stat' + n + '.n', 'Hero number ' + n), T('ra.stat' + n + '.l', 'Hero number ' + n + ', label')]),
    T('ra.chip1.title', 'Floating card 1, title'), T('ra.chip1.text', 'Floating card 1, text'), T('ra.chip2.title', 'Floating card 2, title'), T('ra.chip2.text', 'Floating card 2, text'),
    T('ra.about.eyebrow', 'About, small label'), T('ra.about.title', 'About, heading start'), T('ra.about.mark', 'About, highlighted words'),
    P('ra.about.p1', 'About, first paragraph'), P('ra.about.p2', 'About, second paragraph'), L('ra.about.list', 'About, checklist (one per line)', '<li>{}</li>'),
    P('ra.quote.text', 'Yellow quote band, quote'), T('ra.quote.label', 'Yellow quote band, label'),
    T('ra.cover.eyebrow', 'Exam coverage, small label'), T('ra.cover.title', 'Exam coverage, heading start'), T('ra.cover.mark', 'Exam coverage, highlighted words'), P('ra.cover.lead', 'Exam coverage, introduction'),
    ...[1, 2, 3].flatMap(n => [T('ra.cover' + n + '.tag', 'Exam card ' + n + ', small label'), T('ra.cover' + n + '.title', 'Exam card ' + n + ', title'), P('ra.cover' + n + '.text', 'Exam card ' + n + ', text')]),
    T('ra.feat.eyebrow', 'Features, small label'), T('ra.feat.title', 'Features, heading start'), T('ra.feat.mark', 'Features, highlighted words'), P('ra.feat.lead', 'Features, introduction'),
    ...[1, 2, 3, 4, 5, 6].flatMap(n => [T('ra.feat' + n + '.title', 'Feature ' + n + ', title'), P('ra.feat' + n + '.text', 'Feature ' + n + ', text')]),
    T('ra.shots.eyebrow', 'Screenshots, small label'), T('ra.shots.title', 'Screenshots, heading start'), T('ra.shots.mark', 'Screenshots, highlighted word'),
    T('ra.tut.eyebrow', 'Tutorial, small label'), T('ra.tut.title', 'Tutorial, heading start'), T('ra.tut.mark', 'Tutorial, highlighted words'), P('ra.tut.lead', 'Tutorial, introduction'),
    ...[1, 2, 3, 4].flatMap(n => [T('ra.step' + n + '.title', 'Step ' + n + ', title'), P('ra.step' + n + '.text', 'Step ' + n + ', text')]),
    T('ra.tut.play.small', 'Tutorial download button, small text'), T('ra.tut.play.big', 'Tutorial download button, big text'), T('ra.tut.yt', 'Tutorial, YouTube link text'),
    T('ra.plans.eyebrow', 'Plans, small label'), T('ra.plans.title', 'Plans, heading start'), T('ra.plans.mark', 'Plans, highlighted words'), P('ra.plans.lead', 'Plans, introduction'),
    ...[1, 2, 3].flatMap(n => [T('ra.plan' + n + '.tag', 'Plan ' + n + ', small label'), T('ra.plan' + n + '.title', 'Plan ' + n + ', name'), T('ra.plan' + n + '.price', 'Plan ' + n + ', price in pesos (number only)'), T('ra.plan' + n + '.once', 'Plan ' + n + ', payment note'), P('ra.plan' + n + '.text', 'Plan ' + n + ', description'), T('ra.plan' + n + '.renew', 'Plan ' + n + ', renewal line'), T('ra.plan' + n + '.btn', 'Plan ' + n + ', button')]),
    T('ra.plans.note', 'Plans, note below the cards'),
    T('ra.lead.eyebrow', 'Lead, small label'), T('ra.lead.title', 'Lead, heading start'), T('ra.lead.mark', 'Lead, highlighted words'),
    T('ra.lead.name', 'Lead, name'), T('ra.lead.role', 'Lead, position'), P('ra.lead.p1', 'Lead, first paragraph'), P('ra.lead.p2', 'Lead, second paragraph'), P('ra.lead.p3', 'Lead, third paragraph'),
    T('ra.cta.eyebrow', 'Closing band, small label'), T('ra.cta.title', 'Closing band, heading start'), T('ra.cta.mark', 'Closing band, highlighted words'), P('ra.cta.lead', 'Closing band, text'),
    T('ra.cta.play.small', 'Closing download button, small text'), T('ra.cta.play.big', 'Closing download button, big text'),
    T('ra.cta.phone.label', 'Contact, phone label'), T('ra.cta.phone', 'Contact, phone shown'), H('ra.cta.phone.href', 'Contact, phone link (tel:+63...)'),
    T('ra.cta.fb.label', 'Contact, Facebook label'), T('ra.cta.fb', 'Contact, Facebook shown'), H('ra.cta.fb.href', 'Contact, Facebook link'),
    T('ra.cta.email.label', 'Contact, email label'), { key: 'ra.cta.email', label: 'Contact, email', type: 'email' },
  ] },
  // Apply Now / Enroll Now popups and the footer social links (built by tools/site-buttons.js), saved to every page that has them
  ...[['college', 'Colleges', 'PNTC Colleges', COLLEGE_PAGES, 'Apply Now'], ['shs', 'Senior High School', 'SHS', SHS_PAGES, 'Enroll Now']].map(([p, site, dir, list, btn]) => ({
    id: 'enroll-' + p, site, title: 'Enrollment popup', note: `Opens from every ${btn} button on the ${site} pages and asks New Student or Old Student. Saved to all ${list.length} pages.`,
    files: list.map(f => dir + '/' + f), fields: [
      H(p + '.enroll.new.href', 'New Student link'), H(p + '.enroll.old.href', 'Old Student link'),
      T(p + '.enroll.tag', 'Small label'), T(p + '.enroll.title', 'Heading'), T(p + '.enroll.sub', 'Question under the heading'),
      T(p + '.enroll.new', 'New Student button'), T(p + '.enroll.new.sub', 'New Student button, small text'),
      T(p + '.enroll.old', 'Old Student button'), T(p + '.enroll.old.sub', 'Old Student button, small text'),
    ] })),
  { id: 'social-links', site: 'Main Site', title: 'Social links in the footers', note: 'Used in the footers of the Main Site, PNSC, College and Senior High School pages. Leave a link empty to hide its icon (for example Instagram until the account is ready). LinkedIn shows on the Main Site only. Saved to every page.',
    files: [...MAIN_SOCIAL_PAGES, ...COLLEGE_PAGES.map(f => 'PNTC Colleges/' + f), ...SHS_PAGES.map(f => 'SHS/' + f)], fields: [
      H('social.fb', 'Facebook'), H('social.tiktok', 'TikTok'), H('social.ig', 'Instagram (empty hides the icon)'), H('social.yt', 'YouTube (empty hides the icon)'), H('social.li', 'LinkedIn (empty hides the icon)'),
    ] },
  { id: 'training-social', site: 'Training Center', title: 'Social links in the footer', note: 'The Facebook and TikTok links in the Training Center footer, on every Training Center page. Leave a link empty to hide its icon.', files: TRAINING_PAGES, fields: [
    H('mtc.social.fb', 'Facebook'), H('mtc.social.tiktok', 'TikTok'), H('mtc.social.ig', 'Instagram (empty hides the icon)'), H('mtc.social.yt', 'YouTube (empty hides the icon)'),
  ] },
  // Closing band and footer on every page of each site (built by tools/site-footer.js), saved to all pages of that site
  ...[
    ['main', 'Main Site', MAIN_PAGES, [T('main.cta.eyebrow', 'Band, small label'), T('main.cta.line1', 'Band, heading line 1'), T('main.cta.line2', 'Band, heading line 2'), P('main.cta.sub', 'Band, text'),
      T('main.cta.btn1', 'Band, button 1 text'), H('main.cta.btn1.href', 'Band, button 1 link'), T('main.cta.btn2', 'Band, button 2 text'), H('main.cta.btn2.href', 'Band, button 2 link'), T('main.cta.btn3', 'Band, button 3 text'), H('main.cta.btn3.href', 'Band, button 3 link')]],
    ['pnsc', 'PNSC', PNSC_PAGES, [T('pnsc.cta.tag', 'Band, small label'), T('pnsc.cta.title', 'Band, heading'), P('pnsc.cta.sub', 'Band, text'),
      T('pnsc.cta.phone', 'Band, phone shown'), H('pnsc.cta.phone.href', 'Band, phone link (tel:+63...)'), { key: 'pnsc.cta.email', label: 'Band, email', type: 'email' }]],
    ['college', 'Colleges', COLLEGE_PAGES.map(f => 'PNTC Colleges/' + f), [T('college.cta.eyebrow', 'Band, small label'), T('college.cta.line1', 'Band, heading line 1'), T('college.cta.line2', 'Band, heading line 2'), P('college.cta.sub', 'Band, text'), T('college.cta.btn', 'Band, button text (opens the enrollment popup)')]],
    ['shs', 'Senior High School', SHS_PAGES.map(f => 'SHS/' + f), [T('shs.cta.eyebrow', 'Band, small label'), T('shs.cta.line1', 'Band, heading line 1'), T('shs.cta.line2', 'Band, heading line 2'), P('shs.cta.sub', 'Band, text'), T('shs.cta.btn', 'Band, first button text (opens the enrollment popup)'), T('shs.cta.btn2', 'Band, second button text'), H('shs.cta.btn2.href', 'Band, second button link')]],
    ['training', 'Training Center', TRAINING_PAGES, [T('training.cta.eyebrow', 'Band, small label'), T('training.cta.mark', 'Band, heading line 1 (Training Center name, first part)'), T('training.cta.rest', 'Band, heading line 2 (Training Center name, second part)'), P('training.cta.sub', 'Band, text'),
      T('training.cta.btn1', 'Band, button 1 text'), H('training.cta.btn1.href', 'Band, button 1 link'), T('training.cta.btn2', 'Band, button 2 text'), H('training.cta.btn2.href', 'Band, button 2 link'), P('training.cta.note', 'Band, note under the buttons')]],
  ].map(([id, site, files, band]) => ({
    id: 'footer-' + id, site, title: 'Closing band and footer', note: `The yellow band and the footer at the bottom of every ${site} page. Saved to all ${files.length} pages. Social links have their own section.`, files, fields: [
      ...band,
      T(`footer.${id}.tagline`, 'Footer, name under the logo'), P(`footer.${id}.desc`, 'Footer, short description'),
      T(`footer.${id}.addr`, 'Footer, address'), T(`footer.${id}.phone`, 'Footer, phone shown'), H(`footer.${id}.phone.href`, 'Footer, phone link (tel:+63...)'),
      { key: `footer.${id}.email`, label: 'Footer, email', type: 'email' },
      ...(id === 'college' || id === 'training' ? [T(`footer.${id}.hours`, 'Footer, office hours')] : []),
      // Main site: both locations
      ...(id === 'main' ? [T('footer.main.loc', 'Footer, first location name'),
        T('footer.main.mnl.loc', 'Footer, second location name'), T('footer.main.mnl.addr', 'Footer, second location address'),
        T('footer.main.mnl.phone', 'Footer, second location phone shown'), H('footer.main.mnl.phone.href', 'Footer, second location phone link (tel:+63...)'),
        { key: 'footer.main.mnl.email', label: 'Footer, second location email', type: 'email' }] : []),
      // Training Center: Client Relations Officers
      ...(id === 'training' ? [T('footer.training.cro.title', 'Footer, officers heading'),
        ...[1, 2, 3, 4].flatMap(n => [T(`footer.training.cro${n}`, `Footer, officer number ${n} shown`), H(`footer.training.cro${n}.href`, `Footer, officer number ${n} link (tel:+63...)`)])] : []),
      T(`footer.${id}.copy`, 'Footer, name in the copyright line'),
    ] })),
];

module.exports = { GROUPS, LEADERS, escHtml, decode, getSlot, setSlot, getAttr, setAttr, readField, writeField, readGroup, writeGroup, preserveSlots, CHECK };
