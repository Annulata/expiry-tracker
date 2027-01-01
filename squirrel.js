"use strict";
// Version 8.1: Squirro, an original flying squirrel drawn for this app (no third-party artwork).
// squirrel(host, pose, hold) draws him; every part is its own group, so the body squashes and stretches, the tail and ears follow a beat later,
// the eyes blink on their own and follow your finger, and each moment has its own short move. Everything stops with "Less movement".
const { squirrel, wakeUp, loadMoves, calm } = (() => {
const calm = () => document.documentElement.classList.contains("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
const C = { fur: "#c4713a", deep: "#8a4521", sail: "#e3a468", sailEdge: "#b8622f", cream: "#fcebd3", ink: "#1d2230", pink: "#ee9a86", nut: "#d9984a", cap: "#6e3f22", gold: "#f4b63f" };
const arm = (cls, sx, sy, cx, cy, ex, ey) => `<g class="${cls}"><path d="M${sx} ${sy}Q${cx} ${cy} ${ex} ${ey}" fill="none" stroke="${C.fur}" stroke-width="8.500" stroke-linecap="round"/><circle cx="${ex}" cy="${ey}" r="4.800" fill="${C.deep}"/></g>`;
const L = (cx, cy, ex, ey) => arm("sArmL", 44, 86, cx, cy, ex, ey), R = (cx, cy, ex, ey) => arm("sArmR", 76, 86, cx, cy, ex, ey);
const acorn = (x, y, s = 1, cls = "") => `<g class="${cls}"><g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="2" rx="5.600" ry="6.600" fill="${C.nut}"/><path d="M-6.500 -1.500q6.500-8 13 0q-6.500 2.500-13 0z" fill="${C.cap}"/><path d="M0 -5.500v-3" stroke="${C.cap}" stroke-width="1.800" stroke-linecap="round"/><ellipse cx="-2" cy="3" rx="1.400" ry="2.400" fill="#fff" opacity=".35"/></g></g>`;
const ARMS = {
  rest: L(41, 97, 50, 100) + R(79, 97, 70, 100),
  play: L(41, 97, 50, 100) + R(90, 86, 92, 68),
  wave: L(41, 97, 50, 100) + R(92, 80, 96, 58),
  up: L(30, 76, 28, 58) + R(90, 76, 92, 58),
  hug: L(40, 102, 62, 102) + R(80, 102, 58, 102),
  eat: L(44, 80, 54, 76) + R(76, 80, 66, 76),
  glide: L(24, 80, 4, 74) + R(96, 80, 116, 74),
  point: L(41, 97, 50, 100) + R(96, 84, 112, 70),
  hold: L(44, 98, 51, 98) + R(76, 98, 69, 98),
  stretch: L(38, 66, 36, 48) + R(82, 66, 84, 48),
  shrug: L(32, 84, 28, 76) + R(88, 84, 92, 76),
  low: L(40, 100, 42, 110) + R(80, 100, 78, 110),
  side: L(41, 97, 50, 100) + R(88, 88, 94, 78)
};
const EYES = {
  open: `<ellipse cx="48" cy="52" rx="8.200" ry="9.200" fill="#fff"/><ellipse cx="72" cy="52" rx="8.200" ry="9.200" fill="#fff"/><g class="sLook"><g class="sPupil"><circle cx="49" cy="53.500" r="5.400" fill="${C.ink}"/><circle cx="71" cy="53.500" r="5.400" fill="${C.ink}"/><circle cx="51.200" cy="50.800" r="1.900" fill="#fff"/><circle cx="73.200" cy="50.800" r="1.900" fill="#fff"/></g></g>`,
  wide: `<ellipse cx="48" cy="51" rx="9" ry="10.400" fill="#fff"/><ellipse cx="72" cy="51" rx="9" ry="10.400" fill="#fff"/><g class="sLook"><g class="sPupil"><circle cx="48" cy="52" r="4.300" fill="${C.ink}"/><circle cx="72" cy="52" r="4.300" fill="${C.ink}"/><circle cx="49.700" cy="49.800" r="1.500" fill="#fff"/><circle cx="73.700" cy="49.800" r="1.500" fill="#fff"/></g></g>`,
  happy: `<path d="M40.500 54.500q7.500-9 15 0M64.500 54.500q7.500-9 15 0" fill="none" stroke="${C.ink}" stroke-width="3.400" stroke-linecap="round"/>`,
  shut: `<path d="M41 52q7 5.500 14 0M65 52q7 5.500 14 0" fill="none" stroke="${C.ink}" stroke-width="3.200" stroke-linecap="round"/>`
};
const BROWS = { none: "", up: `<path d="M40 38q8-5.500 15-1M80 38q-8-5.500-15-1" fill="none" stroke="${C.deep}" stroke-width="2.800" stroke-linecap="round"/>`, sad: `<path d="M41 40.500q7 .500 13-4M79 40.500q-7 .500-13-4" fill="none" stroke="${C.deep}" stroke-width="2.800" stroke-linecap="round"/>` };
const MOUTHS = {
  smile: `<path d="M53.500 68.500q6.500 5.500 13 0" fill="none" stroke="${C.ink}" stroke-width="2.400" stroke-linecap="round"/>`,
  grin: `<path d="M52 66.500q8 0 16 0q-1 9.500-8 9.500t-8-9.500z" fill="${C.ink}"/><path d="M55.500 72.500q4.500-3 9 0q-2 3-4.500 3t-4.500-3z" fill="${C.pink}"/>`,
  o: `<ellipse cx="60" cy="70.500" rx="3.300" ry="3.900" fill="${C.ink}"/>`,
  frown: `<path d="M54 72q6-4.500 12 0" fill="none" stroke="${C.ink}" stroke-width="2.400" stroke-linecap="round"/>`,
  munch: `<g class="sMunch"><ellipse cx="60" cy="71" rx="4.200" ry="2.600" fill="${C.ink}"/></g>`
};
const SPARK = `<g class="sSpark" fill="${C.gold}"><path d="M12 26l2.400 5.600 5.600 2.400-5.600 2.400L12 42l-2.400-5.600L4 34l5.600-2.400z"/><path d="M106 14l1.800 4.200 4.200 1.800-4.200 1.800-1.800 4.200-1.800-4.200-4.200-1.800 4.200-1.800z"/><circle cx="112" cy="44" r="2.600"/><circle cx="6" cy="60" r="2"/></g>`;
const HEARTS = `<g class="sHeart" fill="#f2637a"><path d="M16 34c-6-5-9-8-9-12a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 4-3 7-9 12z"/><path d="M104 24c-4.500-3.800-7-6-7-9a3.400 3.400 0 0 1 7-.800 3.400 3.400 0 0 1 7 .800c0 3-2.500 5.200-7 9z"/></g>`;
const CAMERA = `<g><rect x="46" y="91" width="28" height="19" rx="5" fill="${C.ink}"/><circle cx="60" cy="100.500" r="6" fill="#3a4257"/><circle cx="60" cy="100.500" r="3.200" fill="#8fd3ff"/><rect x="65" y="88" width="6" height="4" rx="1.500" fill="${C.ink}"/></g>`;
const PENCIL = `<g transform="rotate(-35 72 96)"><rect x="68" y="80" width="7" height="26" rx="2" fill="${C.gold}"/><path d="M68 106h7l-3.500 7z" fill="${C.cream}"/><rect x="68" y="78" width="7" height="4" rx="1.500" fill="${C.pink}"/></g>`;
const MIC = `<g><rect x="64" y="70" width="9" height="14" rx="4.500" fill="${C.ink}"/><rect x="67.500" y="84" width="2" height="12" fill="${C.ink}"/></g>`;
const CLOCK = `<g class="sClock"><circle cx="97" cy="76" r="10" fill="#fff" stroke="${C.ink}" stroke-width="2.400"/><path d="M97 70v6l4 3" fill="none" stroke="${C.ink}" stroke-width="2.200" stroke-linecap="round"/></g>`;
const CRUMBS = `<g class="sCrumb" fill="${C.nut}"><circle cx="52" cy="84" r="1.600"/><circle cx="68" cy="86" r="1.300"/><circle cx="60" cy="88" r="1.100"/></g>`;
const CHEEKS = `<g class="sCheek" fill="${C.fur}"><circle cx="41" cy="66" r="7"/><circle cx="79" cy="66" r="7"/></g>`;
// [eyes, brows, mouth, arms, extra in front, extra behind]
const POSES = {
  "": ["open", "none", "smile", "rest"],
  wave: ["open", "none", "grin", "wave"],
  scan: ["open", "up", "smile", "hold", CAMERA],
  photo: ["open", "up", "smile", "hold", CAMERA],
  type: ["open", "none", "smile", "side", PENCIL],
  speak: ["open", "none", "o", "side", MIC],
  save: ["happy", "none", "grin", "up", "", SPARK],
  notfound: ["wide", "up", "o", "shrug"],
  soon: ["wide", "up", "o", "side", CLOCK],
  expired: ["open", "sad", "frown", "low"],
  yes: ["happy", "none", "grin", "up", "", SPARK],
  no: ["open", "sad", "frown", "low"],
  stretch: ["shut", "none", "o", "stretch"],
  next: ["open", "none", "smile", "point"],
  play: ["open", "none", "smile", "play", acorn(92, 60, 1.35, "sToss")],
  tickle: ["happy", "none", "grin", "hug", "", HEARTS],
  eat: ["happy", "none", "munch", "eat", acorn(60, 76, .8, "sBite") + CRUMBS, ""],
  glide: ["open", "none", "grin", "glide", "", SPARK]
};
const TAIL = `<g class="sTail"><path d="M80 116c26 2 42-18 38-42-3-18-18-28-30-20-9 6-6 18 2 22 9 5 9 18 2 24-4 4-9 6-14 7z" fill="${C.deep}"/><path d="M86 108c16-2 26-15 24-31-1-10-8-17-15-14" fill="none" stroke="${C.fur}" stroke-width="6" stroke-linecap="round" opacity=".55"/></g>`;
const SAIL_FOLDED = `<g class="sSail"><path d="M37 90q-13 13-8 28q4-4 7-1q1-4 5-2z" fill="${C.sail}" stroke="${C.sailEdge}" stroke-width="1.600" stroke-linejoin="round"/><path d="M83 90q13 13 8 28q-4-4-7-1q-1-4-5-2z" fill="${C.sail}" stroke="${C.sailEdge}" stroke-width="1.600" stroke-linejoin="round"/></g>`;
const SAIL_OPEN = `<g class="sSail"><path d="M44 86L4 74q2 14 6 24q4-2 7 1q2-3 6-1q3-3 7 0q3-3 8 0L42 116z" fill="${C.sail}" stroke="${C.sailEdge}" stroke-width="2" stroke-linejoin="round"/><path d="M76 86l40-12q-2 14-6 24q-4-2-7 1q-2-3-6-1q-3-3-7 0q-3-3-8 0L78 116z" fill="${C.sail}" stroke="${C.sailEdge}" stroke-width="2" stroke-linejoin="round"/></g>`;
function draw(pose) {
  const [e, b, m, a, front = "", back = ""] = POSES[pose] || POSES[""];
  return `<svg viewBox="-8 0 146 132" aria-hidden="true"><ellipse class="sShadow" cx="60" cy="126" rx="28" ry="3.600" fill="#000" opacity=".12"/><g class="sAll">${back}${TAIL}
${a === "glide" ? SAIL_OPEN : SAIL_FOLDED}<g class="sBody"><path d="M60 74c22 0 28 22 26 36-1 10-12 14-26 14s-25-4-26-14c-2-14 4-36 26-36z" fill="${C.fur}"/><ellipse cx="60" cy="104" rx="15.500" ry="16.500" fill="${C.cream}"/><ellipse cx="47" cy="123" rx="9.500" ry="4.600" fill="${C.deep}"/><ellipse cx="73" cy="123" rx="9.500" ry="4.600" fill="${C.deep}"/></g>
<g class="sHead"><g class="sEarL"><path d="M36 34L31 9q3-5 8-1l12 18z" fill="${C.fur}"/><path d="M37.500 27.500L35 15l8 10z" fill="${C.pink}"/></g><g class="sEarR"><path d="M84 34l5-25q-3-5-8-1L69 26z" fill="${C.fur}"/><path d="M82.500 27.500L85 15l-8 10z" fill="${C.pink}"/></g>
<path d="M60 21c26 0 34 18 32 35-2 16-16 24-32 24S30 72 28 56c-2-17 6-35 32-35z" fill="${C.fur}"/><path d="M60 49c14-4 26 4 24 15-2 10-14 15-24 15s-22-5-24-15c-2-11 10-19 24-15z" fill="${C.cream}"/>
<path d="M44 40.500q4-3 8 0M68 40.500q4-3 8 0" fill="none" stroke="${C.deep}" stroke-width="2" stroke-linecap="round" opacity=".5"/>
${pose === "eat" ? CHEEKS : ""}<circle cx="40" cy="65" r="4.600" fill="${C.pink}" opacity=".45"/><circle cx="80" cy="65" r="4.600" fill="${C.pink}" opacity=".45"/>
<g class="sEyes">${EYES[e]}</g>${BROWS[b]}<path d="M56 61.500h8q0 4.200-4 5.200-4-1-4-5.200z" fill="${C.ink}"/>${MOUTHS[m]}</g>
${ARMS[a]}${front}</g></svg>`;
}
const CSS = `
span.sq>svg{display:block;width:100%;height:auto;overflow:visible}
.sq g,.sq ellipse.sShadow{transform-box:view-box}
.sq .sAll{transform-origin:60px 124px}.sq .sShadow{transform-origin:60px 126px}.sq .sTail{transform-origin:82px 114px}.sq .sHead{transform-origin:60px 80px}
.sq .sEarL{transform-origin:40px 30px}.sq .sEarR{transform-origin:80px 30px}.sq .sEyes{transform-origin:60px 52px}.sq .sArmL{transform-origin:44px 86px}.sq .sArmR{transform-origin:76px 86px}
.sq .sToss{transform-origin:92px 62px}.sq .sBite{transform-origin:60px 76px}.sq .sCheek{transform-origin:60px 66px}.sq .sClock{transform-origin:97px 76px}.sq .sSail{transform-origin:60px 96px}
.sq .sLook{transform:translate(var(--lx,0px),var(--ly,0px));transition:transform .25s ease-out}
@media (prefers-reduced-motion:no-preference){
:root:not(.still) .sq:not(.moving) .sAll{animation:sqBreathe 3.4s ease-in-out infinite}
:root:not(.still) .sq:not(.moving) .sTail{animation:sqSway 3.4s ease-in-out infinite;animation-delay:-.6s}
:root:not(.still) .sq .sEyes{animation:sqBlink var(--blink,5.2s) infinite;animation-delay:var(--blinkAt,0s)}
:root:not(.still) .sq:not(.moving) .sEarR{animation:sqTwitch 7s infinite;animation-delay:var(--blinkAt,0s)}
:root:not(.still) .sq.fid1 .sLook{transform:translate(-3px,0)}:root:not(.still) .sq.fid1.fidb .sLook{transform:translate(3px,-1px)}
:root:not(.still) .sq.fid2 .sTail{animation:sqFlick .9s cubic-bezier(.3,1.6,.5,1)}
:root:not(.still) .sq.fid3 .sAll{animation:sqHop .8s cubic-bezier(.3,.7,.4,1)}:root:not(.still) .sq.fid3 .sShadow{animation:sqShadow .8s}
:root:not(.still) .sq.moving.play .sAll{animation:sqJuggle 1.6s cubic-bezier(.45,0,.55,1) infinite}
:root:not(.still) .sq.moving.play .sToss{animation:sqToss 1.6s cubic-bezier(.45,0,.55,1) infinite}
:root:not(.still) .sq.moving.play .sArmR{animation:sqFling 1.6s cubic-bezier(.45,0,.55,1) infinite}
:root:not(.still) .sq.moving.play .sPupil{animation:sqWatch 1.6s cubic-bezier(.45,0,.55,1) infinite}
:root:not(.still) .sq.moving.play .sTail{animation:sqSway 1.6s ease-in-out infinite}
:root:not(.still) .sq.moving.play .sShadow{animation:sqShadowJ 1.6s cubic-bezier(.45,0,.55,1) infinite}
:root:not(.still) .sq.moving:is(.yes,.save) .sAll{animation:sqJump .95s cubic-bezier(.3,.7,.4,1) 2}
:root:not(.still) .sq.moving:is(.yes,.save) .sShadow{animation:sqShadow .95s 2}
:root:not(.still) .sq.moving:is(.yes,.save,.glide) .sSpark{animation:sqSpark .95s ease-out 2}
:root:not(.still) .sq.moving:is(.yes,.save) .sArmL{animation:sqCheerL .475s ease-in-out 4 alternate}
:root:not(.still) .sq.moving:is(.yes,.save) .sArmR{animation:sqCheerR .475s ease-in-out 4 alternate}
:root:not(.still) .sq.moving.wave .sArmR{animation:sqWave .42s ease-in-out 6 alternate}
:root:not(.still) .sq.moving.wave .sAll{animation:sqLean 2.52s ease-in-out}
:root:not(.still) .sq.moving.tickle .sAll{animation:sqWiggle .16s ease-in-out 8 alternate}
:root:not(.still) .sq.moving.tickle .sHeart{animation:sqFloat 1.3s ease-out}
:root:not(.still) .sq.moving.tickle .sTail{animation:sqFlick .5s cubic-bezier(.3,1.6,.5,1) 2}
:root:not(.still) .sq.moving.eat .sHead{animation:sqNibble .24s ease-in-out infinite alternate}
:root:not(.still) .sq.moving.eat .sCheek{animation:sqPuff .48s ease-in-out infinite alternate}
:root:not(.still) .sq.moving.eat .sBite{animation:sqBite 1.6s steps(4) forwards}
:root:not(.still) .sq.moving.eat .sCrumb{animation:sqCrumb .8s ease-in infinite}
:root:not(.still) .sq.moving.eat .sMunch{animation:sqMunch .24s ease-in-out infinite alternate;transform-origin:60px 71px}
:root:not(.still) .sq.moving.soon .sAll{animation:sqShake .5s ease-in-out 2}
:root:not(.still) .sq.moving.soon .sClock{animation:sqTick 1s steps(4) infinite}
:root:not(.still) .sq.moving:is(.expired,.no) .sHead{animation:sqDroop 1.6s ease-out forwards}
:root:not(.still) .sq.moving:is(.expired,.no) .sEarL{animation:sqEarDownL 1.6s ease-out forwards}
:root:not(.still) .sq.moving:is(.expired,.no) .sEarR{animation:sqEarDownR 1.6s ease-out forwards}
:root:not(.still) .sq.moving.notfound .sHead{animation:sqTilt 1.4s ease-in-out infinite alternate}
:root:not(.still) .sq.moving.stretch .sAll{animation:sqStretch 1.4s ease-in-out}
:root:not(.still) .sq.moving.next .sArmR{animation:sqPoint .6s ease-in-out infinite alternate}
:root:not(.still) .sq.moving:is(.scan,.photo,.type,.speak) .sAll{animation:sqBreathe 1.6s ease-in-out infinite}
:root:not(.still) .sq.moving.speak .sPupil{animation:sqWatch 2s ease-in-out infinite}
:root:not(.still) .sq.moving.glide .sAll{animation:sqGlide 2.2s ease-in-out infinite}
:root:not(.still) .sq.moving.glide .sSail{animation:sqFlutter .5s ease-in-out infinite alternate}
:root:not(.still) .sq.moving.glide .sShadow{animation:sqShadowG 2.2s ease-in-out infinite}
}
@keyframes sqBreathe{0%,100%{transform:none}50%{transform:scale(1.015,1.035)}}
@keyframes sqSway{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(6deg)}}
@keyframes sqBlink{0%,93%,100%{transform:none}95.500%{transform:scaleY(.1)}}
@keyframes sqTwitch{0%,90%,100%{transform:none}92%{transform:rotate(12deg)}94%{transform:rotate(-4deg)}96%{transform:rotate(8deg)}}
@keyframes sqFlick{0%,100%{transform:none}35%{transform:rotate(-16deg)}65%{transform:rotate(10deg)}}
@keyframes sqHop{0%,100%{transform:none}18%{transform:scale(1.08,.9)}45%{transform:translateY(-12px) scale(.95,1.06)}75%{transform:scale(1.05,.95)}}
@keyframes sqShadow{0%,100%{transform:none;opacity:.12}45%{transform:scale(.7);opacity:.06}}
@keyframes sqJuggle{0%,100%{transform:none}12%{transform:scale(1.07,.91)}24%{transform:translateY(-5px) scale(.96,1.05)}40%,60%{transform:none}86%{transform:scale(1.05,.94)}}
@keyframes sqToss{0%,12%{transform:none}24%{transform:translate(-4px,-34px) rotate(160deg)}50%{transform:translate(-10px,-62px) rotate(380deg)}76%{transform:translate(-4px,-34px) rotate(560deg)}88%,100%{transform:translate(0,0) rotate(720deg)}}
@keyframes sqFling{0%,100%{transform:none}10%{transform:rotate(14deg)}24%{transform:rotate(-26deg)}40%,70%{transform:rotate(-8deg)}88%{transform:rotate(10deg)}}
@keyframes sqWatch{0%,12%,100%{transform:none}50%{transform:translate(1.500px,-4px)}88%{transform:translate(0,1px)}}
@keyframes sqShadowJ{0%,100%{transform:none}12%{transform:scale(1.08)}24%{transform:scale(.9)}}
@keyframes sqJump{0%,100%{transform:none}16%{transform:scale(1.1,.86)}42%{transform:translateY(-26px) scale(.93,1.1)}58%{transform:translateY(-28px) rotate(-4deg)}80%{transform:scale(1.08,.9)}90%{transform:scale(.98,1.02)}}
@keyframes sqSpark{0%{opacity:0;transform:scale(.4)}40%{opacity:1;transform:scale(1.1)}100%{opacity:0;transform:scale(1.3)}}
@keyframes sqCheerL{from{transform:rotate(8deg)}to{transform:rotate(-14deg)}}
@keyframes sqCheerR{from{transform:rotate(-8deg)}to{transform:rotate(14deg)}}
@keyframes sqWave{from{transform:rotate(-18deg)}to{transform:rotate(22deg)}}
@keyframes sqLean{0%,100%{transform:none}20%,80%{transform:rotate(-4deg)}}
@keyframes sqWiggle{0%{transform:rotate(-7deg) scale(1.04,.95)}100%{transform:rotate(7deg) scale(.97,1.03)}}
@keyframes sqFloat{0%{opacity:0;transform:translateY(8px) scale(.6)}25%{opacity:1}100%{opacity:0;transform:translateY(-26px) scale(1.1)}}
@keyframes sqNibble{from{transform:none}to{transform:translateY(2px) rotate(-1.500deg)}}
@keyframes sqPuff{from{transform:scale(.85)}to{transform:scale(1.1)}}
@keyframes sqBite{0%{transform:none}100%{transform:scale(.2);opacity:.2}}
@keyframes sqCrumb{0%{opacity:0;transform:none}20%{opacity:1}100%{opacity:0;transform:translateY(24px)}}
@keyframes sqMunch{from{transform:scaleY(1)}to{transform:scaleY(.3)}}
@keyframes sqShake{0%,100%{transform:none}25%{transform:translateX(-3px) rotate(-2deg)}75%{transform:translateX(3px) rotate(2deg)}}
@keyframes sqTick{to{transform:rotate(360deg)}}
@keyframes sqDroop{to{transform:translateY(3px) rotate(-6deg)}}
@keyframes sqEarDownL{to{transform:rotate(-28deg)}}
@keyframes sqEarDownR{to{transform:rotate(28deg)}}
@keyframes sqTilt{from{transform:rotate(-8deg)}to{transform:rotate(8deg)}}
@keyframes sqStretch{0%,100%{transform:none}40%,60%{transform:scale(.94,1.1)}}
@keyframes sqPoint{from{transform:none}to{transform:translate(4px,-2px)}}
@keyframes sqGlide{0%,100%{transform:translateY(-6px) rotate(-5deg)}50%{transform:translateY(-14px) rotate(5deg)}}
@keyframes sqFlutter{from{transform:scaleY(1)}to{transform:scaleY(.9)}}
@keyframes sqShadowG{0%,100%{transform:scale(.8);opacity:.08}50%{transform:scale(.65);opacity:.05}}
`;
document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
const timers = new WeakMap();
function squirrel(host, pose = "", hold = 2600) {
  clearTimeout(timers.get(host)); delete host.dataset.wait;
  host.classList.remove("moving", "fid1", "fid2", "fid3", "fidb", ...Object.keys(POSES).filter(Boolean)); host.classList.add("sq"); if (pose && pose in POSES) host.classList.add(pose, "moving");
  if (!host.style.getPropertyValue("--blinkAt")) { host.style.setProperty("--blinkAt", -(Math.random() * 5).toFixed(2) + "s"); host.style.setProperty("--blink", (4.2 + Math.random() * 2.4).toFixed(2) + "s"); }
  host.innerHTML = draw(pose in POSES ? pose : "");
  if (pose && hold) timers.set(host, setTimeout(() => host.isConnected && squirrel(host), hold));
}
// Home, once each time the app opens: eyes shut, a big stretch, then the pose.
function wakeUp(host, pose) {
  if (calm()) return squirrel(host, pose());
  squirrel(host, "stretch", 0); host.dataset.wait = "1";
  setTimeout(() => { if (host.dataset.wait) squirrel(host, pose()); }, 1400);
}
const loadMoves = () => Promise.resolve();
// Eyes follow your finger, a tap tickles him, and now and then he fidgets on his own.
const shown = () => [...document.querySelectorAll("span.sq")].filter(h => { if (!h.isConnected || !h.offsetWidth) return false; const r = h.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
let lookAt = 0;
addEventListener("pointermove", e => {
  if (calm() || Date.now() - lookAt < 60) return; lookAt = Date.now();
  for (const h of shown()) { const r = h.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * .4), d = Math.hypot(dx, dy) || 1; h.style.setProperty("--lx", (dx / d * Math.min(2.6, d / 40)).toFixed(2) + "px"); h.style.setProperty("--ly", (dy / d * Math.min(2, d / 40)).toFixed(2) + "px"); }
}, { passive: true });
addEventListener("pointerdown", e => {
  const h = e.target.closest && e.target.closest("span.sq"); if (!h || h.classList.contains("moving") || h.closest(".stage")) return;
  squirrel(h, ["tickle", "yes", "wave"][Math.floor(Math.random() * 3)], 1500); if (window.buzz) buzz("light");
}, { passive: true });
setInterval(() => {
  if (calm() || document.hidden) return;
  for (const h of shown()) { if (h.classList.contains("moving") || Math.random() < .45) continue; const k = "fid" + (1 + Math.floor(Math.random() * 3)); h.classList.add(k); if (k === "fid1") setTimeout(() => h.classList.add("fidb"), 600); setTimeout(() => h.classList.remove(k, "fidb"), 1300); }
}, 6500);
return { squirrel, wakeUp, loadMoves, calm };
})();
