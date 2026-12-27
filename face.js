// The living face: a layered SVG version of the logo.
const faceSVG = `<svg class="face" viewBox="0 0 200 240" role="img" aria-label="Mr. Boom"><g class="head">
<path class="s" d="M47 58C55 25 90 12 122 23S168 47 184 34C186 75 155 100 120 90S80 53 48 66C32 75 34 100 46 128"/>
<path class="s" d="M61 50C75 27 105 28 130 40S165 58 180 49C172 85 140 94 118 75S78 46 61 50M88 41C113 38 126 68 160 62"/>
<path class="s" d="M42 68C25 95 40 125 43 140Q50 195 100 222Q150 195 157 140C161 120 175 90 171 62M50 98C48 62 70 62 105 78"/>
<g class="brows"><path class="t" d="M62 100q14-7 28-1M110 99q14-6 28 1"/></g>
<g class="eye"><ellipse cx="76" cy="121" rx="7" ry="7"/></g><g class="eye"><ellipse cx="124" cy="121" rx="7" ry="7"/></g>
<path class="s thin" d="M56 111Q76 104 93 112Q96 130 82 141Q62 148 57 128ZM107 112Q124 104 144 111L143 128Q138 148 118 141Q104 130 107 112ZM93 112q7-6 14 0M56 111l-9-4M144 111l9-4"/>
<path class="mouth" d="M82 171Q100 166 118 171Q100 182 82 171Z"/><path class="t grin" d="M78 167Q100 190 122 167"/></g>
<path class="s" d="M52 188L22 210Q60 232 100 236Q140 232 178 210L148 188M70 205L100 232L130 205"/></svg>`;
document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute"><linearGradient id="ag" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".45" stop-color="#8b94a3"/><stop offset=".7" stop-color="#dfe4ec"/><stop offset="1" stop-color="#737c8d"/></linearGradient></svg>`);
document.querySelector(".halo").innerHTML = faceSVG;
document.querySelector(".orb").outerHTML = faceSVG;

let moodTimer;
function mood(name, ms = 2200) {
  document.body.dataset.mood = name;
  clearTimeout(moodTimer);
  moodTimer = setTimeout(() => delete document.body.dataset.mood, ms);
}
const isDhap = (t) => /(^|[^\p{L}\p{M}])(dhap|ধাপ)(?![\p{L}\p{M}])/iu.test(t);
new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => {
  const msg = n.querySelector?.(".msg");
  if (!msg || !$("go").disabled && !live) return;
  if (n.classList.contains("user")) { if (isDhap(msg.textContent)) mood("wince"); }
  else {
    const smile = () => document.body.dataset.mood !== "wince" && mood("smile");
    if (!msg.querySelector(".dots")) return smile();
    // Still thinking: smile when the reply replaces the dots.
    new MutationObserver((_, o) => { o.disconnect(); smile(); }).observe(msg, { childList: true });
  }
}))).observe($("log"), { childList: true });

// Real lip-sync from an AnalyserNode; CSS loops the mouth when there is none.
function lipSync(analyser, alive) {
  const data = new Uint8Array(analyser.fftSize);
  const step = () => {
    if (!alive()) { document.body.classList.remove("synced"); return; }
    analyser.getByteTimeDomainData(data);
    const rms = Math.sqrt(data.reduce((a, v) => a + ((v - 128) / 128) ** 2, 0) / data.length);
    document.body.style.setProperty("--m", (0.35 + Math.min(rms * 8, 2.4)).toFixed(2));
    requestAnimationFrame(step);
  };
  document.body.classList.add("synced");
  step();
}
