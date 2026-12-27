// Desktop dashboard: side panels, hero, alerts and waveform.
const icon = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const icons = {
  Chat: '<path d="M21 12a9 8 0 0 1-13 7l-5 2 2-5a9 8 0 1 1 16-4z"/>',
  Mail: '<path d="M3 5h18v14H3zM3 6l9 7 9-7"/>',
  Tasks: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  Memory: '<path d="M12 4a4 4 0 0 0-8 3 4 4 0 0 0 0 8 4 4 0 0 0 8 3 4 4 0 0 0 8-3 4 4 0 0 0 0-8 4 4 0 0 0-8-3v16"/>',
  Settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>',
  Camera: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
  Alert: '<path d="M12 4l10 16H2zM12 10v4M12 17v.5"/>',
};
document.head.insertAdjacentHTML("beforeend", '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600&display=swap">');
document.body.insertAdjacentHTML("beforeend", `
<aside class="side" id="left"><h3>Quick Navigation</h3>${["Chat", "Mail", "Tasks", "Memory", "Settings", "Camera"].map((n) => `<button class="nav${n === "Chat" ? " on" : ""}" data-nav="${n}">${icon(icons[n])}${n}</button>`).join("")}<div class="me">Active<small>Sir</small></div></aside>
<aside class="side" id="right"><h3>Recent Alerts</h3><div id="alerts"></div><div class="wavehead"><span>Acoustic Waveform</span><span id="livedot">● Idle</span></div><canvas id="wave" width="360" height="120"></canvas></aside>
<dialog id="panel"><h2></h2><div></div><button class="primary">Close</button></dialog>`);
const ticks = (side) => `<path d="M${side} 62Q${side < 150 ? side - 44 : side + 44} 150 ${side} 238" stroke-dasharray="2 5" stroke-width="6" opacity=".45"/>`;
$("chat").insertAdjacentHTML("afterbegin", `<div id="hero"><svg class="ring" viewBox="0 0 300 300" style="width:min(460px,90%);height:auto;aspect-ratio:3/2;max-height:34vh" preserveAspectRatio="xMidYMid meet">
<g stroke="#aab6c8" fill="none"><circle cx="150" cy="150" r="128" stroke-width="3" style="filter:drop-shadow(0 0 10px #c6d4ee)"/>${ticks(2)}${ticks(298)}
<path d="M-70 150H20M280 150h90M14 40l18 18M286 40l-18 18M14 260l18-18M286 260l-18-18"/></g><image href="logo.png" x="62" y="55" width="176" height="190"/></svg>
<h1>MR. BOOM</h1><div class="badges"><span>[AI.VER 4.2]</span><b id="status">System active</b><span>[SECURE.LN]</span></div></div>`);
document.querySelector("#hero svg").style.overflow = "visible";

$("attach").innerHTML = icon('<path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/>');
$("go").innerHTML = icon('<path d="M3 4l19 8-19 8 3-8zM6 12h8" fill="currentColor"/>');
$("go").insertAdjacentHTML("beforebegin", `<button type="button" id="wavebtn" aria-label="Start voice chat">${icon('<path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/>')}</button>`);
$("wavebtn").onclick = () => $("talk").click();
$("talk").insertAdjacentHTML("beforebegin", `<button id="menu" class="icon" aria-label="Menu">${icon('<path d="M4 6h16M4 12h16M4 18h16"/>')}</button>`);
$("menu").onclick = () => document.body.classList.toggle("menu");

// Wide screens open straight into the chat, as in the dashboard design.
const wide = matchMedia("(min-width:1100px)");
const showHome = home;
home = (on) => showHome(on && !wide.matches);

async function openPanel(title, sources) {
  const d = $("panel"), box = d.querySelector("div");
  d.querySelector("h2").textContent = title;
  d.querySelector("button").onclick = () => d.close();
  box.replaceChildren();
  for (const [table, columns, text] of sources) {
    let query = db.from(table).select("id," + columns);
    if (table === "followups") query = query.eq("done", false);
    if (table === "reminders") query = query.eq("sent", false);
    const { data, error } = await query;
    if (error) box.append(el("p", error.message));
    for (const row of data ?? []) {
      const item = el("div", "", "item");
      item.append(el("span", text(row)), button("Delete", async () => {
        if (!confirm("Delete this?")) return;
        const r = await db.from(table).delete().eq("id", row.id);
        r.error ? alert(r.error.message) : item.remove();
      }));
      box.append(item);
    }
  }
  if (!box.children.length) box.append(el("p", "Nothing here yet."));
  if (!d.open) d.showModal();
}
const when = (t) => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const actions = {
  Chat: () => home(false),
  Mail: () => { $("text").value = "Summarise my important emails from the last three days."; $("send").requestSubmit(); },
  Tasks: () => openPanel("Tasks", [["followups", "task", (x) => x.task], ["reminders", "body,due_at", (x) => `${x.body}\n${when(x.due_at)}`], ["plans", "day,body", (x) => `${x.day}\n${x.body}`]]),
  Memory: () => openPanel("Memory", [["memories", "fact", (x) => x.fact]]),
  Settings: () => $("gear").click(),
  Camera: () => $("camera").click(),
};
document.querySelectorAll("[data-nav]").forEach((b) => (b.onclick = () => {
  document.body.classList.remove("menu");
  actions[b.dataset.nav]();
}));

async function loadAlerts() {
  if (!db || $("gear").hidden) return;
  let list = [];
  try { list = (await google({ action: "alerts" })).alerts.map((a) => ({ ...a, kind: /security|alert|warning/i.test(a.title + a.text) ? "Alert" : "Mail" })); } catch {}
  if (list.length < 3) {
    const { data } = await db.from("reminders").select("body,due_at").eq("sent", false).gt("due_at", new Date().toISOString()).order("due_at").limit(3 - list.length);
    list.push(...(data ?? []).map((r) => ({ title: r.body, text: when(r.due_at), kind: "Tasks" })));
  }
  $("alerts").replaceChildren(...(list.length ? list : [{ title: "All clear", text: "No alerts right now", kind: "Tasks" }]).map((a) => {
    const card = el("div", "", "alert"), body = el("div", "");
    card.innerHTML = icon(icons[a.kind]);
    body.append(el("b", a.title), el("small", a.text));
    card.append(body);
    return card;
  }));
}
new MutationObserver(() => {
  document.body.classList.toggle("in", !$("gear").hidden);
  if (!$("gear").hidden) setTimeout(loadAlerts, 500);
}).observe($("gear"), { attributes: true, attributeFilter: ["hidden"] });
setInterval(loadAlerts, 300000);

const status = () => { $("status").textContent = navigator.onLine ? "System active" : "Offline"; $("status").classList.toggle("off", !navigator.onLine); };
addEventListener("online", status); addEventListener("offline", status); status();

// The waveform follows Mr. Boom's voice in live chat and rests otherwise.
const g = $("wave").getContext("2d"), samples = new Uint8Array(512), still = matchMedia("(prefers-reduced-motion:reduce)").matches;
function draw(t = 0) {
  const a = live?.analyser;
  if (a) a.getByteTimeDomainData(samples);
  g.clearRect(0, 0, 360, 120);
  g.strokeStyle = "#465265"; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 60); g.lineTo(360, 60); g.stroke();
  g.strokeStyle = "#e4e9f2"; g.shadowColor = "#c6d4ee"; g.shadowBlur = 10; g.beginPath();
  for (let x = 0; x <= 360; x += 3) {
    const v = a ? ((samples[Math.floor((x / 360) * 511)] - 128) / 128) * 150 : Math.sin(x / 17 - (still ? 0 : t / 600)) * 44 * Math.sin((Math.PI * x) / 360) ** 3;
    g.lineTo(x, 60 + Math.max(-56, Math.min(56, v)));
  }
  g.stroke(); g.shadowBlur = 0;
  $("livedot").textContent = live ? "● Live" : "● Idle";
  if (!still) requestAnimationFrame(draw);
}
draw();
