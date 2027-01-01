"use strict";
const { squirrel, wakeUp, loadMoves, sleepyTree, calm, useDesign, DESIGNS } = (() => {
// The squirrel, drawn for this app. squirrel(host, pose) draws it; reactions move for under a second, then it goes back to resting.
const SQ_CSS = `
span.sq>svg{display:block;width:100%;height:auto;overflow:visible}
.sq g{transform-box:view-box}
.sTail{transform-origin:84px 112px}.sBody{transform-origin:60px 122px}.sHead{transform-origin:59px 78px}.sEyes{transform-origin:59px 51px}
.sEarL{transform-origin:38px 32px}.sEarR{transform-origin:80px 32px}.sArm{transform-origin:40px 90px}.sProp{transform-origin:59px 98px}
.expired .sEarL{transform:rotate(-24deg)}.expired .sEarR{transform:rotate(24deg)}
.expired .sHead{transform:rotate(-3deg) translateY(2px)}.notfound .sHead,.next .sHead{transform:rotate(-8deg)}.speak .sHead{transform:rotate(7deg)}
@media (prefers-reduced-motion:no-preference){
:root:not(.still) .sq .sBody{animation:sBreathe 3s ease-in-out infinite}
:root:not(.still) .sq .sEyes{animation:sBlink 4.3s linear infinite}
:root:not(.still) .sq .sTail{animation:sFlick 5.2s ease-in-out infinite}
:root:not(.still) .moving .sAll{animation:sHop .7s ease-out}
:root:not(.still) .moving .sProp{animation:sPop .5s ease-out both}
:root:not(.still) .moving .sPuff{animation:sPuff .8s linear both}
:root:not(.still) .moving .sSpark{animation:sPuff .6s linear both}
:root:not(.still) .moving.scan .sProp{animation:sLook .8s ease-out both}
:root:not(.still) .moving.type .sPen{animation:sWrite .8s linear}
:root:not(.still) .moving.yes .sProp{animation:sTuck .75s ease-in both}
:root:not(.still) .moving.no .sHead{animation:sNod .8s ease-in-out}
:root:not(.still) .moving:is(.notfound,.next) .sHead{animation:sTilt .6s ease-out both}
:root:not(.still) .moving.expired .sHead{animation:sBow .7s ease-out both}
:root:not(.still) .moving.wave .sArm{animation:sWave .85s ease-in-out}
:root:not(.still) .moving:is(.no,.notfound,.next,.expired,.wave,.type,.scan) .sAll{animation:none}}
@keyframes sBreathe{50%{transform:scale(1.025,.975)}}
@keyframes sBlink{0%,93%,100%{transform:none}96%{transform:scaleY(.08)}}
@keyframes sFlick{0%,70%,100%{transform:none}78%{transform:rotate(7deg)}86%{transform:rotate(-4deg)}93%{transform:rotate(3deg)}}
@keyframes sHop{0%,100%{transform:none}45%{transform:translateY(-7px)}}
@keyframes sPop{0%{transform:scale(.3);opacity:0}70%{transform:scale(1.1);opacity:1}100%{transform:none}}
@keyframes sPuff{0%,65%{opacity:0}80%,100%{opacity:1}}
@keyframes sLook{0%{transform:translate(-14px,30px)}50%{transform:translate(4px,0)}75%{transform:translate(-3px,0)}100%{transform:none}}
@keyframes sWrite{0%,100%{transform:none}20%,60%{transform:translate(5px,-2px)}40%,80%{transform:translate(-3px,2px)}}
@keyframes sTuck{0%{transform:none;opacity:1}75%{transform:translate(18px,-38px) scale(.7);opacity:1}100%{transform:translate(18px,-38px) scale(.2);opacity:0}}
@keyframes sNod{0%,50%,100%{transform:none}25%,75%{transform:translateY(5px)}}
@keyframes sTilt{0%{transform:none}}
@keyframes sBow{0%{transform:none}50%{transform:translateY(6px)}}
@keyframes sWave{0%,100%{transform:none}25%,75%{transform:rotate(14deg)}50%{transform:rotate(-12deg)}}`;
document.head.append(Object.assign(document.createElement("style"), { textContent: SQ_CSS }));

// Version 7, part C: Squirro comes in designs. The drawing uses %NAME% marks that paint() fills from the design in use.
const FUR = "%F%", DEEP = "%D%", CREAM = "%C%", INK = "#2b1a10", SCARF = "%S%";
const DESIGNS = {
  classic: { F: "#cf7a3f", D: "#a9572a", C: "#fdebd3", S: "#1d8197", K: "#17697b", E: "#f3b98d", T: "#e39a62", P: "#f2937a",
    EARS: `<g class="sEarL"><path d="M28 40Q23 18 31 5q14 6 19 23z" fill="%D%"/><path d="M32 30q-2-9 1-15 7 4 9 12z" fill="%E%"/></g><g class="sEarR"><path d="M90 40Q95 18 87 5 73 11 68 28z" fill="%D%"/><path d="M86 30q2-9-1-15-7 4-9 12z" fill="%E%"/></g>`, TAIL: `<path d="M80 118c30 5 53-15 48-44-3-16-15-22-13-36 1-9 11-11 11-20C126 4 99-2 88 16c-9 16 2 32 4 50 2 17-6 28-16 36z" fill="%D%"/><path d="M93 107c17-3 25-17 22-33-3-15-12-24-11-39 1-9 5-14 7-18" fill="none" stroke="%T%" stroke-width="8" stroke-linecap="round"/>` },
  // Hazel: chestnut brown, rounded ears with a tuft, a big curled tail, mustard scarf.
  hazel: { F: "#b8693a", D: "#86471f", C: "#f7e4c8", S: "#e0a21a", K: "#b07d0c", E: "#eaa57a", T: "#d48a56", P: "#ef8f78",
    EARS: `<g class="sEarL"><path d="M27 42Q20 24 30 12q-1-6 3-10 3 5 6 7 10 6 12 20z" fill="%D%"/><path d="M32 32q-3-8 1-15 7 3 9 11z" fill="%E%"/></g><g class="sEarR"><path d="M91 42Q98 24 88 12q1-6-3-10-3 5-6 7-10 6-12 20z" fill="%D%"/><path d="M86 32q3-8-1-15-7 3-9 11z" fill="%E%"/></g>`,
    TAIL: `<path d="M78 119c36 6 60-18 54-50-4-20-20-26-21-40-1-11 8-17 16-14-2-14-24-20-36-8-13 13-6 32-2 48 4 19-2 31-11 41z" fill="%D%"/><path d="M95 108c18-5 26-20 22-37-4-16-15-25-14-40 1-7 5-11 9-12" fill="none" stroke="%T%" stroke-width="8" stroke-linecap="round"/>` },
  // Maple: bright ginger, tall tufted ears, a fluffy tail with soft bumps, teal scarf.
  maple: { F: "#e2652f", D: "#b9481d", C: "#fff1df", S: "#1f8a8c", K: "#166b6d", E: "#ffb48c", T: "#f59a61", P: "#f58a74",
    EARS: `<g class="sEarL"><path d="M27 41Q19 16 25 1q3 5 7 4 13 9 18 23z" fill="%D%"/><path d="M31 31q-3-10 0-18 7 5 9 13z" fill="%E%"/></g><g class="sEarR"><path d="M91 41Q99 16 93 1q-3 5-7 4-13 9-18 23z" fill="%D%"/><path d="M87 31q3-10 0-18-7 5-9 13z" fill="%E%"/></g>`,
    TAIL: `<path d="M80 118c14 4 30 2 40-6 10-8 14-18 12-28 6-8 6-18 0-26 4-9 2-19-6-25 0-10-8-18-19-18-12 0-20 9-20 20 0 6 3 11 6 15-4 8-3 16 1 23-2 8-1 15 2 21-2 10-7 18-16 24z" fill="%D%"/><path d="M96 106c14-4 22-15 20-30-1-12-8-20-8-33 0-8 3-14 7-18" fill="none" stroke="%T%" stroke-width="8" stroke-linecap="round"/>` },
  // Pebble: soft grey, small round ears, a long feathery tail, coral scarf.
  pebble: { F: "#8e98a3", D: "#68727d", C: "#eef1f4", S: "#e0685a", K: "#b44e42", E: "#f1b9b1", T: "#b7c0c9", P: "#f19a8f",
    EARS: `<g class="sEarL"><path d="M28 40Q24 22 35 15q12 1 15 15z" fill="%D%"/><path d="M33 32q-2-8 3-12 6 2 8 9z" fill="%E%"/></g><g class="sEarR"><path d="M90 40Q94 22 83 15q-12 1-15 15z" fill="%D%"/><path d="M85 32q2-8-3-12-6 2-8 9z" fill="%E%"/></g>`,
    TAIL: `<path d="M78 119c42 3 60-26 55-60-3-24-17-42-40-54 5 15 3 28-4 39-9 14-5 31-1 44 3 12-1 23-10 31z" fill="%D%"/><path d="M94 108c20-6 29-24 26-44-3-19-12-34-25-46" fill="none" stroke="%T%" stroke-width="7" stroke-linecap="round"/>` }
,
  // Version 8, part B: Sunny: bold ginger and cream, deep teal scarf, a mustard sun behind. Same ears and tail as Maple; one fur colour, no shading, one round accent behind.
  sunny: { F: "#e8541e", D: "#e8541e", C: "#fff4e6", S: "#0f4c55", K: "#0f4c55", E: "#fff4e6", T: "#fff4e6", P: "#e8541e", BACK: `<circle cx="62" cy="72" r="60" fill="#f5b82e"/>`,
    EARS: `<g class="sEarL"><path d="M27 41Q19 16 25 1q3 5 7 4 13 9 18 23z" fill="%D%"/><path d="M31 31q-3-10 0-18 7 5 9 13z" fill="%E%"/></g><g class="sEarR"><path d="M91 41Q99 16 93 1q-3 5-7 4-13 9-18 23z" fill="%D%"/><path d="M87 31q3-10 0-18-7 5-9 13z" fill="%E%"/></g>`,
    TAIL: `<path d="M80 118c14 4 30 2 40-6 10-8 14-18 12-28 6-8 6-18 0-26 4-9 2-19-6-25 0-10-8-18-19-18-12 0-20 9-20 20 0 6 3 11 6 15-4 8-3 16 1 23-2 8-1 15 2 21-2 10-7 18-16 24z" fill="%D%"/><path d="M96 106c14-4 22-15 20-30-1-12-8-20-8-33 0-8 3-14 7-18" fill="none" stroke="%T%" stroke-width="8" stroke-linecap="round"/>` },
  // Version 8, part B: Mint: rust and cream with a mint scarf and a soft mint circle. Same ears and tail as Maple; one fur colour, no shading, one round accent behind.
  mint: { F: "#c8462b", D: "#c8462b", C: "#fcebd9", S: "#1aa58a", K: "#1aa58a", E: "#fcebd9", T: "#fcebd9", P: "#c8462b", BACK: `<circle cx="62" cy="72" r="60" fill="#bfe9dc"/>`,
    EARS: `<g class="sEarL"><path d="M27 41Q19 16 25 1q3 5 7 4 13 9 18 23z" fill="%D%"/><path d="M31 31q-3-10 0-18 7 5 9 13z" fill="%E%"/></g><g class="sEarR"><path d="M91 41Q99 16 93 1q-3 5-7 4-13 9-18 23z" fill="%D%"/><path d="M87 31q3-10 0-18-7 5-9 13z" fill="%E%"/></g>`,
    TAIL: `<path d="M80 118c14 4 30 2 40-6 10-8 14-18 12-28 6-8 6-18 0-26 4-9 2-19-6-25 0-10-8-18-19-18-12 0-20 9-20 20 0 6 3 11 6 15-4 8-3 16 1 23-2 8-1 15 2 21-2 10-7 18-16 24z" fill="%D%"/><path d="M96 106c14-4 22-15 20-30-1-12-8-20-8-33 0-8 3-14 7-18" fill="none" stroke="%T%" stroke-width="8" stroke-linecap="round"/>` },
  // Version 8, part B: Night: bright orange and white on a charcoal circle, strongest contrast. Same ears and tail as Maple; one fur colour, no shading, one round accent behind.
  night: { F: "#ff6a2b", D: "#ff6a2b", C: "#ffffff", S: "#ffffff", K: "#ffffff", E: "#ffffff", T: "#ffffff", P: "#ff6a2b", BACK: `<circle cx="62" cy="72" r="60" fill="#22262b"/>`,
    EARS: `<g class="sEarL"><path d="M27 41Q19 16 25 1q3 5 7 4 13 9 18 23z" fill="%D%"/><path d="M31 31q-3-10 0-18 7 5 9 13z" fill="%E%"/></g><g class="sEarR"><path d="M91 41Q99 16 93 1q-3 5-7 4-13 9-18 23z" fill="%D%"/><path d="M87 31q3-10 0-18-7 5-9 13z" fill="%E%"/></g>`,
    TAIL: `<path d="M80 118c14 4 30 2 40-6 10-8 14-18 12-28 6-8 6-18 0-26 4-9 2-19-6-25 0-10-8-18-19-18-12 0-20 9-20 20 0 6 3 11 6 15-4 8-3 16 1 23-2 8-1 15 2 21-2 10-7 18-16 24z" fill="%D%"/><path d="M96 106c14-4 22-15 20-30-1-12-8-20-8-33 0-8 3-14 7-18" fill="none" stroke="%T%" stroke-width="8" stroke-linecap="round"/>` }
};
let design = DESIGNS.maple;
const paint = svg => svg.replace(/%([A-Z]+)%/g, (m, k) => design[k] ?? (k === "BACK" ? "" : m)).replace(/%([A-Z]+)%/g, (m, k) => design[k] ?? m);
function useDesign(id) { design = DESIGNS[id] || DESIGNS.maple; }
const acorn = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-9 0c0 9 5 13 9 16 4-3 9-7 9-16z" fill="#e6ac5c"/><path d="M-5 3q0 5 3 8" fill="none" stroke="#f6d398" stroke-width="2" stroke-linecap="round"/><path d="M-11.500 1c0-7 5-10 11.500-10s11.500 3 11.500 10z" fill="#7a4a21"/><path d="M0-8q0-4 3-5" fill="none" stroke="#7a4a21" stroke-width="3" stroke-linecap="round"/></g>`;
const arm = (from, bend, to) => `<path d="M${from}Q${bend} ${to}" fill="none" stroke="${DEEP}" stroke-width="9.500" stroke-linecap="round"/><circle cx="${to.split(" ")[0]}" cy="${to.split(" ")[1]}" r="5.500" fill="${FUR}"/>`;
const LEFT = "40 90", RIGHT = "79 90", both = arm(LEFT, "38 102", "50 102") + arm(RIGHT, "81 102", "69 102");
const star = (x, y, r) => `<path d="M${x} ${y - r}q${r * .2} ${r * .8} ${r} ${r}q${-r * .8} ${r * .2} ${-r} ${r}q${-r * .2} ${-r * .8} ${-r} ${-r}q${r * .8} ${-r * .2} ${r} ${-r}z" fill="#f2b632"/>`;
const eye = x => `<ellipse cx="${x}" cy="51" rx="6.500" ry="7.500" fill="${INK}"/><circle cx="${x + 2.300}" cy="48" r="2.500" fill="#fff"/><circle cx="${x - 2}" cy="54" r="1.200" fill="#fff"/>`;
const EYES = {
  open: eye(44) + eye(74),
  happy: `<path d="M37 53q7-9 14 0M67 53q7-9 14 0" fill="none" stroke="${INK}" stroke-width="3.500" stroke-linecap="round"/>`,
  wink: eye(44) + `<path d="M67 52q7-6 14 0" fill="none" stroke="${INK}" stroke-width="3.500" stroke-linecap="round"/>`,
  soft: eye(44) + eye(74) + `<path d="M37 40l9-4M81 40l-9-4" stroke="${DEEP}" stroke-width="3" stroke-linecap="round"/>`,
  brows: eye(44) + eye(74) + `<path d="M38 37q6-4 11-1M69 36q6-3 11 1" fill="none" stroke="${DEEP}" stroke-width="3" stroke-linecap="round"/>`
};
const SMILE = `<path d="M52 65q3.500 4 7 0 3.500 4 7 0" fill="none" stroke="${INK}" stroke-width="2.200" stroke-linecap="round"/>`;
const OPENS = `<path d="M52 64.500h14q-1 9-7 9t-7-9z" fill="#8c2f2a"/><path d="M56.500 64.500h5v3.500h-5z" fill="#fff"/>`;
const SMALL = `<path d="M55 67q4-2.500 8 0" fill="none" stroke="${INK}" stroke-width="2.200" stroke-linecap="round"/>`;
// [eyes, mouth, arms and things held in front, extra things on the head]
const POSES = {
  "": ["open", SMILE, `<g class="sProp">${acorn(59, 98)}</g>${both}`],
  wave: ["happy", OPENS, `<g class="sArm">${arm(LEFT, "22 86", "16 66")}</g>${arm(RIGHT, "84 102", "72 105")}`],
  scan: ["open", SMILE, `${arm(RIGHT, "84 102", "72 105")}<g class="sProp"><path d="M36 66 27 84" stroke="#7a4a21" stroke-width="6" stroke-linecap="round"/><circle cx="43" cy="51" r="16" fill="#e6f6f8" stroke="${SCARF}" stroke-width="4"/><ellipse cx="44" cy="52" rx="9.500" ry="10.500" fill="${INK}"/><circle cx="47.500" cy="47" r="3.700" fill="#fff"/><circle cx="41" cy="57" r="1.800" fill="#fff"/>${arm(LEFT, "26 96", "27 85")}</g>`],
  photo: ["wink", SMILE, `<g class="sProp"><rect x="40" y="88" width="38" height="25" rx="5" fill="#34474d"/><rect x="51" y="83" width="14" height="7" rx="2" fill="#34474d"/><circle cx="59" cy="101" r="8.500" fill="#dfeef1"/><circle cx="59" cy="101" r="5.500" fill="${SCARF}"/><circle cx="57" cy="99" r="1.700" fill="#fff"/><circle cx="73" cy="93" r="1.800" fill="#f2b632"/></g>${arm(LEFT, "32 100", "41 104")}${arm(RIGHT, "87 100", "77 104")}<g class="sSpark">${star(88, 82, 10)}</g>`],
  type: ["open", SMILE, `<g class="sProp"><rect x="43" y="88" width="30" height="27" rx="3" fill="#fff" stroke="#7d8f95" stroke-width="2"/><path d="M48 96h18M48 102h13" stroke="#9fb1b7" stroke-width="2.500" stroke-linecap="round"/></g>${arm(LEFT, "34 102", "44 107")}<g class="sPen"><path d="M66 107 80 91" stroke="#f2b632" stroke-width="5" stroke-linecap="round"/><path d="M64 109.500l1.500-4.500 3 2.500z" fill="${INK}"/>${arm(RIGHT, "88 98", "76 99")}</g>`],
  speak: ["open", OPENS, `${arm(RIGHT, "84 102", "72 105")}${arm(LEFT, "20 84", "21 56")}<g class="sSpark" fill="none" stroke="${SCARF}" stroke-width="3.500" stroke-linecap="round"><path d="M9 47q-4 7 0 14M1 42q-7 12 0 24"/></g>`],
  save: ["happy", OPENS, `<g class="sProp">${acorn(59, 99, 1.150)}</g>${both}<g class="sSpark">${star(14, 34, 9)}${star(22, 84, 6)}${star(6, 60, 5)}</g>`],
  notfound: ["brows", SMALL, `${arm(LEFT, "36 104", "52 105")}${arm(RIGHT, "86 88", "70 78")}`, `<g class="sSpark"><path d="M7 21q0-9 8-9t8 7q0 5-7 8v5" fill="none" stroke="${SCARF}" stroke-width="5" stroke-linecap="round"/><circle cx="16" cy="41" r="3.200" fill="${SCARF}"/></g>`],
  soon: ["brows", SMILE, `<g class="sProp"><circle cx="59" cy="101" r="13" fill="#fff" stroke="#c98a1b" stroke-width="4"/><path d="M59 94v7l5 3" fill="none" stroke="${INK}" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/></g>${arm(LEFT, "34 104", "46 106")}${arm(RIGHT, "85 104", "72 106")}`],
  expired: ["soft", SMILE, `<g class="sProp"><path d="M59 114q-1-11 5-17" fill="none" stroke="#7a4a21" stroke-width="2.500" stroke-linecap="round"/><path d="M63 98q-13 1-15-10 13-3 15 10z" fill="#b89a55"/><path d="M64 97q2-10 12-9 0 10-12 9z" fill="#9c8347"/></g>${arm(LEFT, "38 106", "53 109")}${arm(RIGHT, "81 106", "65 109")}`],
  yes: ["happy", SMILE, `<g class="sProp sGone">${acorn(59, 98)}</g>${both}<g class="sSpark">${star(12, 40, 8)}${star(20, 82, 6)}</g>`, `<g class="sPuff"><circle cx="84" cy="63" r="11" fill="${CREAM}"/><path d="M80 70q6 2 10-3" fill="none" stroke="#dfb68c" stroke-width="2.500" stroke-linecap="round"/></g>`],
  no: ["open", SMILE, `<g class="sProp">${acorn(59, 98)}</g>${both}`],
  stretch: ["happy", OPENS, `${arm(LEFT, "18 74", "13 40")}${arm(RIGHT, "100 74", "105 40")}`],
  next: ["happy", SMILE, `${arm(LEFT, "38 100", "56 99")}${arm(RIGHT, "84 104", "70 107")}`],
  // Version 8: playing with his acorn on the first screen (loops), giggling when tapped, and munching an acorn after each save.
  play: ["open", SMILE, `${arm(LEFT, "38 102", "50 102")}<g class="sArmR">${arm(RIGHT, "94 84", "97 62")}</g><g class="sToss">${acorn(97, 48, .9)}</g>`],
  tickle: ["happy", OPENS, `${arm(LEFT, "30 106", "50 110")}${arm(RIGHT, "90 106", "70 110")}`, `<g class="sHeart" fill="#f2637a"><path d="M14 30c-6-5-9-8-9-12a4.500 4.500 0 0 1 9-1 4.500 4.500 0 0 1 9 1c0 4-3 7-9 12z"/><path d="M104 22c-4-3.500-6-5.500-6-8a3 3 0 0 1 6-.700 3 3 0 0 1 6 .700c0 2.500-2 4.500-6 8z" opacity=".85"/></g>`],
  eat: ["happy", SMALL, `${arm(LEFT, "40 82", "51 76")}${arm(RIGHT, "80 82", "67 76")}<g class="sBite">${acorn(59, 70, .72)}</g><g class="sCrumb" fill="#c98a4a"><circle cx="50" cy="86" r="1.800" style="--x:-6px"/><circle cx="68" cy="88" r="1.500" style="--x:7px"/><circle cx="58" cy="90" r="1.300" style="--x:1px"/></g>`, `<g class="sCheek" fill="%P%" opacity=".75"><circle cx="38" cy="64" r="7"/><circle cx="80" cy="64" r="7"/></g>`]
};
document.head.append(Object.assign(document.createElement("style"), { textContent: `
.sAll{transform-origin:60px 122px}.sToss{transform-origin:97px 52px}.sArmR{transform-origin:79px 90px}.sBite{transform-origin:59px 72px}.sCheek{transform-origin:59px 64px}
@media (prefers-reduced-motion:no-preference){
:root:not(.still) .moving.play .sAll{animation:none}
:root:not(.still) .moving.play .sToss{animation:sToss 1.5s cubic-bezier(.45,0,.55,1) infinite}
:root:not(.still) .moving.play .sArmR{animation:sFling 1.5s ease-in-out infinite}
:root:not(.still) .moving.play .sEyes{animation:sWatch 1.5s ease-in-out infinite}
:root:not(.still) .moving.tickle .sAll{animation:sWiggle .9s ease-in-out}
:root:not(.still) .moving.tickle .sHeart path{animation:sFloat 1.2s ease-out both}
:root:not(.still) .moving.tickle .sHeart path+path{animation-delay:.25s}
:root:not(.still) .moving.eat .sAll{animation:none}
:root:not(.still) .moving.eat .sHead{animation:sChew .34s ease-in-out 5}
:root:not(.still) .moving.eat .sBite{animation:sBite 1.7s linear both}
:root:not(.still) .moving.eat .sCheek{animation:sPuffC .34s ease-in-out 5}
:root:not(.still) .moving.eat .sCrumb circle{animation:sCrumb .7s .35s ease-in 2 both}}
@keyframes sToss{0%,100%{transform:none}48%{transform:translate(-6px,-38px) rotate(180deg)}52%{transform:translate(-6px,-38px) rotate(200deg)}}
@keyframes sFling{0%,100%{transform:none}8%{transform:rotate(-14deg)}18%{transform:rotate(4deg)}26%{transform:none}90%{transform:rotate(5deg)}}
@keyframes sWatch{0%,100%{transform:none}50%{transform:translate(2px,-3px)}}
@keyframes sWiggle{0%,100%{transform:none}12%{transform:rotate(-7deg) scale(1.05,.95)}28%{transform:rotate(7deg) scale(.97,1.03)}44%{transform:rotate(-5deg) scale(1.04,.96)}60%{transform:rotate(4deg)}78%{transform:rotate(-2deg)}}
@keyframes sFloat{0%{opacity:0;transform:translateY(10px) scale(.4)}30%{opacity:1}100%{opacity:0;transform:translateY(-24px) scale(1.1)}}
@keyframes sChew{50%{transform:translateY(2px) scale(1.01,.97)}}
@keyframes sPuffC{50%{transform:scale(1.15)}}
@keyframes sBite{0%,20%{transform:none;opacity:1}21%,45%{transform:scale(.78)}46%,70%{transform:scale(.55)}71%,90%{transform:scale(.3);opacity:1}100%{transform:scale(0);opacity:0}}
@keyframes sCrumb{0%{opacity:0;transform:none}20%{opacity:1}100%{opacity:0;transform:translate(var(--x),16px)}}` }));
document.styleSheets[document.styleSheets.length - 1].insertRule(".sGone{opacity:0}");
const head = (eyes, mouth, extra = "") => `%EARS%
<path d="M59 22c23 0 36 13 36 30S80 80 59 80 23 69 23 52s13-30 36-30z" fill="${FUR}"/><path d="M59 23q-5 9 0 18 5-9 0-18z" fill="${DEEP}"/><path d="M59 57c10-6 26-3 27 6 0 10-12 17-27 17s-27-7-27-17c1-9 17-12 27-6z" fill="${CREAM}"/>
<circle cx="32" cy="63" r="5" fill="%P%" opacity=".6"/><circle cx="86" cy="63" r="5" fill="%P%" opacity=".6"/>${eyes}<path d="M55 58h8l-4 4.500z" fill="${INK}" stroke="${INK}" stroke-width="1.500" stroke-linejoin="round"/>${mouth}${extra}`;
function draw(pose, box = "") {
  const [e, mouth, front, extra = ""] = POSES[pose];
  return paint(`<svg viewBox="-8 0 146 128" ${box} aria-hidden="true"><g class="sAll">%BACK%
<g class="sTail">%TAIL%</g>
<g class="sBody"><ellipse cx="60" cy="99" rx="26" ry="24" fill="${FUR}"/><ellipse cx="59" cy="103" rx="17" ry="18" fill="${CREAM}"/><ellipse cx="45" cy="122" rx="12" ry="5.500" fill="${DEEP}"/><ellipse cx="74" cy="122" rx="12" ry="5.500" fill="${DEEP}"/></g>
<g class="sHead">${head(`<g class="sEyes">${EYES[e]}</g>`, mouth, extra)}</g>
<path d="M39 81q20 9 40 0l1 7q-21 9-42 0z" fill="${SCARF}"/><path d="M73 86l9 13-9 2-5-13z" fill="%K%"/>${front}</g></svg>`);
}
const sqTimers = new WeakMap();
// Four moves are Lottie files. Until the player is here, and with reduced motion, the drawing above is used instead.
const MOVE = { "": "idle", save: "saved", soon: "expiring" }, players = new Map();
let moves = null;
const canMove = () => window.lottie && window.MOVES && !calm();
function loadMoves() {
  if (calm()) return Promise.resolve();
  const get = src => new Promise((ok, no) => document.head.append(Object.assign(document.createElement("script"), { src, onload: ok, onerror: no })));
  return moves = moves || Promise.all([get("lottie.js"), get("moves.js")]).then(() => { lottie.setSubframeRendering && lottie.setSubframeRendering(false); for (const h of document.querySelectorAll("span.sq")) if (h.firstChild && !players.has(h) && !h.classList.contains("moving") && !h.dataset.wait) squirrel(h); }).catch(() => {});
}
// A squirrel that is off the screen is paused, and one that has left the page is let go.
const seen = new IntersectionObserver(list => { for (const { target, isIntersecting } of list) { const p = players.get(target); if (!p) continue; if (!target.isConnected) stop(target); else if (isIntersecting) { if (!p.done) p.play(); } else p.pause(); } });
function stop(host) { const p = players.get(host); if (p) { players.delete(host); seen.unobserve(host); p.destroy(); } }
function play(host, name, then) {
  for (const [h, p] of players) if (!h.isConnected && Date.now() - p.born > 2000) stop(h);
  stop(host); host.textContent = "";
  const p = lottie.loadAnimation({ container: host, renderer: "svg", loop: name === "idle", autoplay: true, animationData: JSON.parse(JSON.stringify(MOVES[name])) });
  if (name !== "idle") p.setSpeed(1.1);  // every reaction stays under a second
  const svg = host.firstChild, whole = svg && svg.querySelector("g[clip-path]"); if (whole) whole.removeAttribute("clip-path");  // a jump may go above its box
  if (svg) svg.setAttribute("aria-hidden", "true");
  p.born = Date.now(); p.addEventListener("complete", () => { p.done = true; if (then) then(); }); players.set(host, p); seen.observe(host);
}
// Home, once each time the app opens: asleep, then up. If the player is slow, it's simply awake.
function wakeUp(host, pose) {
  if (calm()) return squirrel(host, pose());
  clearTimeout(sqTimers.get(host)); stop(host); host.classList.remove("moving", ...Object.keys(POSES).filter(Boolean)); host.classList.add("sq"); host.dataset.wait = "1";
  host.innerHTML = draw("").replace(EYES.open, `<path d="M37 51q7 7 14 0M67 51q7 7 14 0" fill="none" stroke="${INK}" stroke-width="3.500" stroke-linecap="round"/>`);
  const go = () => { if (!host.dataset.wait) return; clearTimeout(late); if (canMove()) { delete host.dataset.wait; play(host, "wake", () => squirrel(host, pose())); } else squirrel(host, pose()); }, late = setTimeout(go, 1500);
  loadMoves().then(go);
}
function squirrel(host, pose = "", hold = 2600) {
  clearTimeout(sqTimers.get(host)); delete host.dataset.wait;
  host.classList.remove("moving", ...Object.keys(POSES).filter(Boolean)); host.classList.add("sq"); if (pose) host.classList.add(pose, "moving");
  if (pose in MOVE && canMove()) play(host, MOVE[pose]); else { stop(host); host.innerHTML = draw(pose); }
  if (pose && hold) sqTimers.set(host, setTimeout(() => squirrel(host), hold));
}
// First visit: asleep in the tree hole, then up in 2 seconds. Stir 0-0.45, eyes 0.3-0.6, stretch 0.85-1.35, climb out 1.35-2.
const TREE_CSS = `
.tree{display:block;width:100%;height:100%;overflow:hidden}.tree svg{overflow:visible}.tree>svg{display:block;width:100%;height:100%}
.tree g{transform-box:view-box}.tCurl{transform-origin:180px 246px}.tSit,.tStretch{transform-origin:180px 256px}.tOut{transform-origin:184px 282px}
.tree .tSit,.tree .tStretch,.tree .tOut,.tree .cHalf,.tree .cOpen,.awake .tCurl,.awake .zzz,.waking .zzz{opacity:0}.awake .tOut{opacity:1}
@media (prefers-reduced-motion:no-preference){
:root:not(.still) .asleep .tCurl{animation:tSnooze 3.4s ease-in-out infinite}
:root:not(.still) .asleep .zzz path{animation:tZ 3.4s ease-in-out infinite}
:root:not(.still) .asleep .zzz path:nth-child(2){animation-delay:.5s}:root:not(.still) .asleep .zzz path:nth-child(3){animation-delay:1s}
:root:not(.still) .waking .tCurl{animation:tStir .75s ease-in-out both}
:root:not(.still) .waking .cShut{animation:tHide 1ms .3s both}
:root:not(.still) .waking .cHalf{animation:tHalf .22s .3s linear}
:root:not(.still) .waking .cOpen{animation:tShow 1ms .52s both}
:root:not(.still) .waking .tSit{animation:tRise .25s .65s ease-out backwards,tHold .25s .65s linear}
:root:not(.still) .waking .tStretch{animation:tReach .45s .9s ease-in-out}
:root:not(.still) .waking .tOut{animation:tClimb .65s 1.35s ease-in-out forwards}}
@keyframes tSnooze{50%{transform:scale(1.02,1.045)}}
@keyframes tZ{0%,100%{opacity:.15;transform:translateY(5px)}50%{opacity:1;transform:none}}
@keyframes tStir{0%{transform:none}20%{transform:rotate(-4deg)}40%{transform:rotate(3deg)}60%{transform:rotate(-1deg)}80%{transform:none;opacity:1}100%{transform:scale(.96,.8);opacity:0}}
@keyframes tHide{to{opacity:0}}@keyframes tShow{to{opacity:1}}@keyframes tHalf{0%,99%{opacity:1}100%{opacity:0}}
@keyframes tRise{0%{transform:translateY(46px) scale(1.05,.8)}}@keyframes tHold{0%,100%{opacity:1}}
@keyframes tReach{0%{opacity:1;transform:scale(1.04,.93)}55%{opacity:1;transform:scale(.96,1.1)}100%{opacity:1;transform:none}}
@keyframes tClimb{0%{opacity:1;transform:translate(-4px,-77px) scale(.9)}18%{opacity:1;transform:translate(-4px,-66px) scale(.94,.8)}50%{opacity:1;transform:translate(0,-118px) scale(.96,1.05)}80%{opacity:1;transform:translateY(5px) scale(1.06,.93)}100%{opacity:1;transform:none}}`;
document.head.append(Object.assign(document.createElement("style"), { textContent: TREE_CSS }));
function drawTree() {
  const shut = `<path d="M37 51q7 7 14 0M67 51q7 7 14 0" fill="none" stroke="${INK}" stroke-width="3.500" stroke-linecap="round"/>`;
  const half = eye(44) + eye(74) + `<path d="M35 51V41h18v10zM65 51V41h18v10z" fill="${FUR}"/><path d="M37 51h14M67 51h14" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  // Maple leaves to match Squirro: five points and a short stem.
  const leaf = (x, y, a, c) => `<g transform="translate(${x} ${y}) rotate(${a}) translate(24 -6) rotate(90) scale(1.150)"><path d="M0-21l5 10 8-4-2 10 10 1-8 7 3 7-10-2-3 8-1 6h-4l-1-6-3-8-10 2 3-7-8-7 10-1-2-10 8 4z" fill="${c}"/><path d="M-2 4v16" stroke="${c}" stroke-width="2.500" stroke-linecap="round"/></g>`;
  return paint(`<svg viewBox="0 0 360 390" aria-hidden="true"><defs><clipPath id="hole"><path d="M92 -60h176v225a88 86 0 0 1-176 0z"/></clipPath></defs>
<path d="M52-400Q70 0 44 230T14 900H346Q330 440 314 230T312-400z" fill="#8d5f3f"/><path d="M80-300Q92 40 70 250M292-300Q278 60 296 260M112 280q-6 40-14 60M262 276q4 40 12 66M250-200q6 120 10 200" fill="none" stroke="#754a2e" stroke-width="6" stroke-linecap="round"/>
<ellipse cx="180" cy="165" rx="102" ry="99" fill="#a9764f"/><ellipse cx="180" cy="165" rx="102" ry="99" fill="none" stroke="#754a2e" stroke-width="4"/><ellipse cx="180" cy="165" rx="88" ry="86" fill="#3b2518"/>
<g clip-path="url(#hole)"><ellipse cx="180" cy="252" rx="86" ry="26" fill="#5b3a26"/>
<g class="tCurl"><ellipse cx="190" cy="214" rx="62" ry="40" fill="${DEEP}"/><g transform="translate(78 128) rotate(-7 80 80) scale(1.250)">${head(`<g class="cShut">${shut}</g><g class="cHalf">${half}</g><g class="cOpen">${EYES.open}</g>`, SMILE)}</g><path d="M252 196c16 36-26 52-70 50-30-1-56-3-68-10" fill="none" stroke="${DEEP}" stroke-width="34" stroke-linecap="round"/><path d="M250 206c4 24-28 34-66 33-26 0-46-2-60-6" fill="none" stroke="%T%" stroke-width="10" stroke-linecap="round"/></g>
<g class="tSit sq">${draw("", 'x="91" y="126" width="180" height="157.800"')}</g><g class="tStretch sq">${draw("stretch", 'x="91" y="126" width="180" height="157.800"')}</g></g>
<g class="zzz" fill="none" stroke="#fdebd3" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M222 146h11l-11 12h11"/><path d="M236 118h14l-14 15h14"/><path d="M218 94h17l-17 18h17"/></g>
<path d="M-400 366H760v22H-400z" fill="#754a2e"/><path d="M-400 366H760v6H-400z" fill="#a9764f"/>
${leaf(4, 58, -20, "#e2652f")}${leaf(-10, 92, 14, "#f0b43c")}${leaf(356, 40, 200, "#c94a1f")}${leaf(372, 84, 168, "#f0b43c")}${leaf(20, 366, -38, "#f59a61")}${leaf(326, 366, -120, "#e2652f")}
<g class="tOut sq">${draw("", 'x="84" y="195" width="200" height="175.300"')}</g></svg>`);
}
const calm = () => document.documentElement.classList.contains("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
// Draws the sleeping squirrel. wake() starts the 2 seconds; calling it again, or reduced motion, jumps to awake.
function sleepyTree(host, onAwake) {
  let timer; host.className = "tree asleep"; host.innerHTML = drawTree();
  const up = () => { clearTimeout(timer); timer = null; host.className = "tree awake"; onAwake(); };
  return () => { if (host.className.includes("awake")) return; if (timer || calm()) return up(); host.className = "tree waking"; timer = setTimeout(() => host.isConnected && up(), 2000); };
}
return { squirrel, wakeUp, loadMoves, sleepyTree, calm, useDesign, DESIGNS };
})();
