// Journey Together: the facilitation page (2026-11-16).
//
// The page that runs the two workshop days in place of slides. Cam chose
// direction C ("Passage") from ../web-directions/ on 2026-11-16; this folder
// is that direction built out. The other two directions stay there as a record.
//
//   node build.mjs  ->  data.js   (window.JT)
//
// The agenda wording, the palette and the fleet glyph are read out of the
// site's build (../../journey-together-chart/build.mjs), so this page says
// what the site says. Re-run after any agenda or route change.
//
// BEATS below is the content: how each agenda entry is cut into screens, how
// the two breakouts run, and the cues to the materials in the room.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contours } from '../../journey-together-chart/node_modules/d3-contour/src/index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(HERE, '..', '..', 'journey-together-chart');
const CANVAS = path.join(HERE, '..', '..', 'journey-together-canvas');
const COAST = JSON.parse(fs.readFileSync(path.join(SITE, 'coast-data.json'), 'utf8'));
const SRC = fs.readFileSync(path.join(SITE, 'build.mjs'), 'utf8');

const between = (start, endMarker) => {
  const a = SRC.indexOf(start);
  if (a < 0) throw new Error('not found in site build.mjs: ' + start);
  const b = SRC.indexOf(endMarker, a);
  if (b < 0) throw new Error('not found in site build.mjs: ' + endMarker);
  return SRC.slice(a, SRC.indexOf('\n', b));
};
const AGENDA_SRC = between('const SESSIONS = [', "ENTRIES.forEach((e) => { e.at = COAST.at[e.key];");
const { ENTRIES } = new Function('COAST', `${AGENDA_SRC}\nreturn { ENTRIES };`)(COAST);
const P = new Function(`${between('const P = {', '};')}\nreturn P;`)();
const ANCHOR = new Function(`${between("const ANCHOR = '", "';")}\nreturn ANCHOR;`)();
const OBJECTIVES = [...SRC.matchAll(/<span class="obj-n">(\d)<\/span><p>([^<]+)<\/p>/g)].map((m) => [m[1], m[2]]);
const OBJ_INTRO = SRC.match(/<p class="obj-intro">([^<]+)<\/p>/)[1];
const TARGET = SRC.match(/<p class="target"><b>([^<]+)<\/b>([^<]+)<\/p>/).slice(1);
if (OBJECTIVES.length !== 3) throw new Error('objectives not found in site build.mjs');
const CANOE_D = fs.readFileSync(path.join(CANVAS, 'dugout-canoe.svg'), 'utf8').match(/<path[^>]*\sd="([^"]+)"/)[1];

// --- this page only: Day 1 afternoon, after the 2026-11-17 call --------------------
// Cam, 2026-11-17: override here only. The invite site and the print agenda
// keep the published wording until Sierra's revised Word agenda is final, so
// they disagree with this page for Day 1 afternoon until then.
//   - 1:30 is not a breakout: people walk the four posters freely, then the
//     room looks at each one together, before coffee. "Gallery walk" is my
//     name for it (Sierra asked for a better one than "milling around").
//   - After coffee: a table breakout on activities first, the draft mission
//     last, in plenary. The report-out item is gone (it happens at 1:30).
//   - The times are provisional: roughly what Sierra said on the call. Her
//     numbers did not add up and she is fixing them in the Word version.
//   - The 2:30 title is mine. Cam asked for a new title under the same stop.
{
  const by = Object.fromEntries(ENTRIES.filter((e) => e.day === 1).map((e) => [e.key, e]));
  const retime = (e, t) => { e.when = e.when.replace(e.t, t); e.t = t; };
  if (by.s4.lead !== 'Breakout group discussions' || by.h3.t !== '2:50 pm' || by.s5.t !== '3:10 pm' || by.s5.items.length !== 3)
    throw new Error('the site agenda for Day 1 afternoon has changed: check the overrides in the facilitation build');
  by.s4.lead = 'Gallery walk';
  retime(by.h3, '2:15 pm'); by.h3.title = 'Coffee break';
  retime(by.s5, '2:30 pm'); by.s5.title = 'Potential activities and the draft mission';
  by.s5.items = [by.s5.items[2], by.s5.items[1]];
}

// --- photos -----------------------------------------------------------------------
// Sierra, 2026-11-17: photos of the waterway behind the welcome (not of the
// speaker). Put image files in photos/welcome/ beside this file and rebuild;
// the folder then has to be uploaded with the page. None supplied yet.
const photosIn = (dir) => {
  const p = path.join(HERE, 'photos', dir);
  return fs.existsSync(p) ? fs.readdirSync(p).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort().map((f) => `photos/${dir}/${f}`) : [];
};

// --- times ---------------------------------------------------------------------
const mins = (t) => { const m = /(\d+):(\d+) (am|pm)/.exec(t); return (+m[1] % 12 + (m[3] === 'pm' ? 12 : 0)) * 60 + +m[2]; };
ENTRIES.forEach((e, i) => {
  const next = ENTRIES[i + 1];
  e.start = mins(e.t);
  e.end = next && next.day === e.day ? mins(next.t) : null; // an entry runs until the next one that day
});

// --- boards: where highlights are typed and shown back --------------------------------
// The room works on paper first (Cam, 2026-11-16): tables write on posters and
// sticky notes, and someone types the highlights here at report-out. Column
// titles are agenda wording, except the ones in [brackets].
const S = Object.fromEntries(ENTRIES.filter((e) => e.kind === 'session').map((e) => [e.key, e]));
const splitQ = (s) => s.replace(/<i>.*?<\/i>\s*/, '').split(/(?<=\?)\s+/);
const BOARDS = {
  s4: { cols: S.s4.items },
  mission: { cols: ['Reactions and suggested changes'] },
  // seed: the Day 1 tables' ideas, typed in here overnight (Cam, 2026-11-17:
  // "come back to a Claude session and add in stuff over night"). One string
  // per idea. They show until someone edits the board on the room laptop.
  activities: { cols: ['Potential future WSC activities'], rank: true, seed: [[]] },
  takeaways: { cols: ['Take-aways from Day 1'] },
  s7: { cols: S.s7.items },
  gaps: { cols: ['Who is missing?', 'What more information do we need?'] },
  steps: { cols: ['Next steps', 'Owners', 'Timeline'] },
};

// --- beats: how each entry is cut into screens ----------------------------------
// Agenda wording is quoted from the site's build. Everything else is one of:
//   [square brackets]  a placeholder for content someone else supplies (shown
//                      on screen as a quiet line, without the brackets);
//   steps              how a breakout runs. The wording is mine; the formats
//                      are from the 2026-11-16 call with Sierra (poster
//                      rotation at 1:30 Day 1; self-selecting groups at 10:45
//                      Day 2). 9:30 Day 1 is plenary only (Cam, 2026-11-16);
//   cues               pointers to the materials in the room.
// There are no timers (Cam and Sierra, 2026-11-16).
const cue = (kind, text) => ({ kind, text });
// The Nations as the invite site's Fleet band lists them: Nanwakolas members in
// big house order, then the Central Coast Nations. Read from the site's build,
// never typed here.
const NATIONS = new Function(`${between('const NATIONS = [', '];')}\nreturn NATIONS;`)().map((n) => n[1]);
if (NATIONS.length !== 9) throw new Error('expected nine Nations in the site build');
// The draft mission statement, as Cam pasted it in full on 2026-11-18.
const MISSION = 'The WSC is a forum for promoting safe maritime operations and minimizing shipping impacts through the Central Coast and North Vancouver Island waterways by identifying, developing, and implementing best practices. The relationships cultivated and the knowledge shared through this committee will lead to improved understanding of these waterways and result in better outcomes.';
const PLAN = {
  s1: (e) => [
    // Lena gives the welcome; she is from Wuikinuxv Nation (Cam, 2026-11-16).
    // "Collins" is from Cam's 2026-11-12 note; the spelling is unconfirmed.
    // Order (Sierra, 2026-11-17): Lena, then Transport Canada as co-host.
    // Meghan is finding out who speaks for TC. The industry line is from the
    // 2026-11-16 pass; it did not come up on the 17th.
    { type: 'hold', head: e.items[0], lines: ['Lena Collins, Wuikinuxv Nation', '[Transport Canada: to come.]', '[A voice from industry: to come.]'],
      photos: photosIn('welcome'), ph: photosIn('welcome').length ? null : '[Photos of the waterway: to come.]' },
    { type: 'nations', head: 'The Nations here today' },
    // Diana is the bridge from the earlier PVM table (Sierra and Diana,
    // 2026-11-17), before the "why a WSC" screen. "Diana Chan" is the call
    // transcript's spelling; her organization is not in any source here.
    // Placing both ahead of the purpose review is my reading of the call.
    { type: 'hold', head: '[From PVM 1.0 to 2.0]', lines: ['Diana Chan'], ph: '[Reflections: to come.]' },
    // Who speaks to this is open. Cam offered, if the wording is agreed.
    { type: 'hold', head: '[Why a Waterway Safety Committee, and how it differs from PVM]', ph: '[To come.]' },
    { type: 'objectives', head: e.items[1] },
    { type: 'hold', head: '[Who is in the room]', ph: '[A few take-aways from registration: to come.]' },
    { type: 'route', head: 'The two days' },
  ],
  // The "someone who knows the waterway" screen is dropped (Cam, 2026-11-17):
  // Lena is likely to cover it in the welcome. Put it back if Sierra finds
  // speakers in registration.
  s2: (e) => [
    { type: 'questions', head: 'In plenary', qs: splitQ(e.items[0]).concat(e.items[1]) },
  ],
  // Names as read out on the 2026-11-17 call from Sierra's Word agenda, so
  // they are an automatic transcript's spellings: check them against that
  // agenda. "Noel" is the agenda PDF's spelling; the transcripts say "Noelle".
  // "Aleutian Islands Waterway Safety Committee" is my expansion of the July
  // docx's "AIWSC"; the call only said "Aleut…" and "the Aleutians group".
  s3: (e) => [
    { type: 'hold', head: e.items[0], lines: ['Noel Jones, US Coast Guard'], ph: '[Presenter’s slides.]' },
    { type: 'hold', head: '[Why we are talking about one here]', ph: '[To come.]' },
    { type: 'hold', head: 'WSC panel discussion', lines: ['Paula Doucette, Transport Canada / Victoria Island Waterway Safety Committee', 'Noel Jones, US Coast Guard', 'Buddy Custard, Aleutian Islands Waterway Safety Committee'] },
    // Sierra is making a slide or two after the panel prep call.
    { type: 'hold', head: '[Where these committees work]', ph: '[A map for each example: to come.]' },
    { type: 'questions', head: 'WSC panel discussion', qs: splitQ(e.items[1]) },
  ],
  // Free range, not groups (Cam and Sierra, 2026-11-17). About 20 minutes at
  // the posters, then a volunteer at each one has a few minutes to sort the
  // notes and gives the summary. The step wording is mine.
  s4: (e) => [
    { type: 'breakout', head: e.lead, qs: e.items, qsHead: 'The questions · one poster each',
      steps: ['Four posters round the room, one for each question.', 'Walk round at your own pace. Add your thoughts on sticky notes.', 'Read what is already there, and add what is missing.', 'A volunteer at each poster gathers the notes into a short summary.', 'Together, we look at each poster in turn.'],
      cues: [cue('pack', 'Vessel traffic maps, and other committees’ charters.'), cue('wall', 'The NSB map.')] },
    // Optional: somewhere to type a highlight as each poster is summarised.
    { type: 'board', head: '[What the posters say]', board: { id: 's4' } },
  ],
  // Activities first, at the tables; the mission last, in plenary, as a
  // starting point to react to (2026-11-17). Sierra is writing the breakout
  // instructions: the question and the steps here are my stand-ins.
  s5: (e) => [
    { type: 'breakout', head: e.items[0], qsHead: 'At your table',
      qs: ['[What should the committee do? What matters most in its first two years?]'],
      steps: ['At your table, brainstorm what a CC-NVI WSC could do.', 'Write your table’s ideas on the sheet.', 'Hand the sheet in before you leave. The ideas come back tomorrow morning.'] },
    { type: 'board', head: e.items[1], mission: 'read', board: { id: 'mission' }, cues: [cue('pack', 'The draft mission statement is on your table.')] },
  ],
  s6: () => [
    { type: 'board', head: 'Take-aways from Day 1', board: { id: 'takeaways' } },
    { type: 'board', head: 'The draft mission statement', mission: 'read', board: { id: 'mission', readonly: true } },
    { type: 'dayplan', head: 'Plan for Day 2' },
  ],
  // In plenary (Sierra, 2026-11-16). She is adding a slide or two of examples for each question.
  s7: (e) => e.items.map((q, n) => (
    { type: 'board', head: q, ph: '[Examples from other committees: to come.]', board: { id: 's7', only: n } })),
  s8: () => [
    { type: 'board', head: 'Suggestions from Day 1', board: { id: 'activities' } },
    // The four questions are Sierra's as she said them on the 2026-11-16 call, not her written wording.
    { type: 'breakout', head: '[Refine and prioritize]', qsHead: 'For each activity',
      qs: ['[What is the issue we would be trying to solve?]', '[How might we try to solve it?]', '[What do we need: people, time, money, regulation?]', '[Who do we need?]'],
      // 2026-11-17: two to four activities ("three is the sweet spot"), and a
      // note-taker with each group. The four questions above are still the
      // 2026-11-16 call's; Sierra worded them differently on the 17th, so
      // they wait for her written version.
      steps: ['Together, choose two to four activities from the list to work on now.', 'Go to the one you most want to work on.', 'Sketch it out with your group, using the four questions. Each group has a note-taker.', 'Each group shares back.'] },
  ],
  s9: (e) => [
    { type: 'mission', head: e.items[0], mission: 'edit' },
    { type: 'board', head: e.items[1], board: { id: 'gaps' } },
    { type: 'board', head: e.items[2], board: { id: 'steps' } },
    // 2026-11-17: the room leaves with a date for an online follow-up, and the
    // working group drafts the terms of reference. The wording is mine.
    { type: 'hold', head: '[Follow-up meeting]', lines: ['[Date: to come. Online, in January or February.]', 'Before then, the working group drafts the terms of reference and the start of a work plan.'] },
    // Sierra's closing round as she described it on the call; the wording is mine.
    { type: 'questions', head: e.items[3], qs: ['[Your closing thoughts.]', '[How ready are you to continue on this journey, and briefly, why?]'] },
  ],
};
const BEATS = [];
ENTRIES.forEach((e, k) => {
  const add = (b) => BEATS.push({ e: k, ...b });
  if (e.kind === 'harbour') {
    if (e.key === 'end') add({ type: 'close' });
    else if (e.end == null) add({ type: 'adjourn' });
    // Lunch on Day 2: the facilitator notes ask for the draft mission on screen.
    else if (e.key === 'h5') add({ type: 'break', mission: 'read' });
    else add({ type: 'break' });
    return;
  }
  add({ type: 'arrive' });
  PLAN[e.key](e).forEach(add);
});

// --- the chart, as <defs> every page shares ------------------------------------------
const esc = (s) => String(s).replace(/&(?!amp;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const r1 = (n) => Math.round(n * 10) / 10;
const { W, H } = COAST;
const sea = `<rect width="${W}" height="${H}" fill="${P.deep}"/>` +
  COAST.bands.map((d, i) => `<path d="${d}" fill="${P.bands[i]}" fill-rule="evenodd"/>`).join('') +
  `<path d="${COAST.lines}" fill="none" stroke="${P.contour}" stroke-width="0.9" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>` +
  `<g font-family="'IBM Plex Mono', monospace" font-style="italic" font-size="13" fill="${P.sounding}" text-anchor="middle">` +
  COAST.soundings.map(([x, y, v]) => `<text x="${x}" y="${y}">${v}</text>`).join('') + '</g>';
const land = `<path d="${COAST.land}" fill="${P.land}" fill-rule="evenodd" vector-effect="non-scaling-stroke"/>`;
const NAME_STYLE = {
  sea: `font-family="'Newsreader', Georgia, serif" font-style="italic" font-size="34" letter-spacing="6" fill="${P.name}"`,
  water: `font-family="'Newsreader', Georgia, serif" font-style="italic" font-size="22" letter-spacing="3" fill="${P.name}"`,
  land: `font-family="'IBM Plex Mono', monospace" font-size="22" letter-spacing="9" fill="${P.ink}" fill-opacity="0.45"`,
  town: `font-family="'IBM Plex Mono', monospace" font-size="14" font-weight="500" letter-spacing="1.5" fill="${P.ink}" fill-opacity="0.78" stroke="${P.land}" stroke-width="4" stroke-linejoin="round" paint-order="stroke"`,
};
const TOWN_AT = { l: [-8, 5, 'end'], r: [8, 5, 'start'], t: [0, -9, 'middle'], b: [0, 19, 'middle'] };
const names = COAST.names.map((n) => {
  const [x, y] = n.at;
  if (n.k === 'town') {
    const [dx, dy, anchor] = TOWN_AT[n.a || 'r'];
    return `<circle cx="${x}" cy="${y}" r="3.4" fill="${P.ink}" fill-opacity="0.75"/><text x="${r1(x + dx)}" y="${r1(y + dy)}" text-anchor="${anchor}" ${NAME_STYLE.town}>${esc(n.t.toUpperCase())}</text>`;
  }
  return `<text x="${x}" y="${y}" text-anchor="middle" ${NAME_STYLE[n.k]}${n.rot ? ` transform="rotate(${n.rot} ${x} ${y})"` : ''}>${esc(n.k === 'land' ? n.t.toUpperCase() : n.t)}</text>`;
}).join('');
const course = 'M' + COAST.course.map(([x, y]) => `${x} ${y}`).join('L');
const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<g id="jt-land">${land}</g>
<g id="jt-base">${sea}<use href="#jt-land" stroke="${P.ink}" stroke-width="0.9"/>${names}<path d="${course}" fill="none" style="stroke:var(--accent)" stroke-width="2.4" stroke-dasharray="9 6" vector-effect="non-scaling-stroke"/></g>
<g id="jt-mini"><rect width="${W}" height="${H}" fill="${P.deep}"/>${COAST.bands.map((d, i) => `<path d="${d}" fill="${P.bands[i]}" fill-rule="evenodd"/>`).join('')}<use href="#jt-land" stroke="${P.ink}" stroke-width="0.6"/><path d="${course}" fill="none" style="stroke:var(--accent)" stroke-width="3.2" stroke-dasharray="0.1 6" stroke-linecap="round" vector-effect="non-scaling-stroke"/></g>
</defs></svg>`;
// The fleet: three dugout canoes and two vessels, the site's glyph.
const FLEET = `<svg viewBox="0 0 130 52" aria-hidden="true"><g fill="${P.ink}">
  <g transform="translate(2,4.5) scale(0.1)"><path d="${CANOE_D}"/></g>
  <g transform="translate(52,2)"><path d="M2,12 L44,12 L42,8 L37,8 L37,4 L9,4 L9,8 L4,8 Z"/></g>
  <g transform="translate(14,20.5) scale(0.1)"><path d="${CANOE_D}"/></g>
  <g transform="translate(64,21)"><path d="M3,12 L36,12 L38,8 L26,8 L26,3 L15,3 L15,8 L5,8 Z"/></g>
  <g transform="translate(38,37.5) scale(0.1)"><path d="${CANOE_D}"/></g>
</g></svg>`;

// Page decoration: the dashed contour lines from the invite site's hero (same
// field and thresholds as DECO in the site's build.mjs), drawn behind the
// content in every direction (Cam, 2026-11-16).
const DECO = (() => {
  const gw = 220, gh = 110, f = new Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = i / gw, y = j / gh;
    f[j * gw + i] = Math.sin(x * 7.1 + Math.sin(y * 3.3) * 1.6) + Math.cos(y * 6.3 - x * 2.2) * 0.8 + Math.sin((x + y) * 13.5) * 0.25;
  }
  const t = [-1.6, -1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2, 1.6];
  const d = contours().size([gw, gh]).thresholds(t)(f).map((g) => g.coordinates.map((poly) => poly.map((ring) =>
    'M' + ring.filter((_, k) => k % 2 === 0).map(([x, y]) => r1(x * 10) + ' ' + r1(y * 10)).join('L') + 'Z').join('')).join('')).join('');
  return '<svg class="deco" viewBox="0 0 2200 1100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="' + d + '" fill="none" stroke="#8FB2C2" stroke-width="1.2" stroke-dasharray="2 4" vector-effect="non-scaling-stroke"/></svg>';
})();

const DATA = {
  built: new Date().toISOString().slice(0, 10),
  W, H, course: COAST.course, defs: DEFS, deco: DECO, fleet: FLEET, anchor: ANCHOR,
  objIntro: OBJ_INTRO, objectives: OBJECTIVES, target: TARGET,
  entries: ENTRIES.map(({ kind, n, day, key, t, when, title, place, purpose, lead, items, obj, at, start, end }) =>
    ({ kind, n, day, key, t, when, title, place: place || null, purpose, lead, items, obj, at, start, end })),
  beats: BEATS, boards: BOARDS, nations: NATIONS, mission: MISSION,
};
const out = `/* Built by build.mjs from the site's build.mjs and coast-data.json. Do not edit. */\nwindow.JT = ${JSON.stringify(DATA)};\n`;
fs.writeFileSync(path.join(HERE, 'data.js'), out);
console.log('data.js', (out.length / 1024).toFixed(0), 'KB;', ENTRIES.length, 'entries;', BEATS.length, 'beats;', Object.keys(BOARDS).length, 'boards');
