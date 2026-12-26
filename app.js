const $ = (id) => document.getElementById(id);
const show = (id) => ["setup", "login", "chat", "memory"].forEach((v) => ($(v).hidden = v !== id));
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || "" });
function home(on) {
  $("home").hidden = !on;
  $("log").hidden = on;
  const h = new Date().getHours();
  const part = h >= 5 && h < 12 ? "Good morning" : h >= 12 && h < 17 ? "Good afternoon" : h >= 17 && h < 21 ? "Good evening" : "Hello, night owl";
  $("greet").textContent = part;
  if (!on) $("log").lastElementChild?.scrollIntoView();
}
const bubble = (text, cls, img, at) => {
  const turn = el("div", "", "turn " + (cls === "user" ? "user" : "model"));
  if (cls !== "user") turn.append(Object.assign(el("img", "", "av"), { src: "logo.png", alt: "Mr. Boom" }));
  const d = el("div", text, "msg " + cls);
  if (img) d.prepend(Object.assign(el("img", ""), { src: img, alt: "Attached photo" }));
  const when = at ? new Date(at) : new Date();
  const today = when.toDateString() === new Date().toDateString();
  turn.append(d, el("time", when.toLocaleString([], { ...(today ? {} : { day: "numeric", month: "short" }), hour: "numeric", minute: "2-digit" })));
  $("log").append(turn);
  home(false);
  return d;
};
function link(node, text) {
  node.replaceChildren(...text.split(/(https?:\/\/\S+)/).map((p, i) =>
    i % 2 ? Object.assign(el("a", new URL(p).hostname), { href: p, target: "_blank", rel: "noopener noreferrer" }) : p));
}
const button = (label, fn) => Object.assign(el("button", label), { onclick: fn });
let db;
// Publishable key only, never a secret key.
const SUPABASE_URL = "https://lukohkxttlsmdoipegog.supabase.co";
const SUPABASE_KEY = "sb_publishable_pIkS8cLqaMc17cRqRylwow_tD8-3yuO";

async function start() {
  const builtIn = SUPABASE_URL.startsWith("https://");
  const url = builtIn ? SUPABASE_URL : localStorage.getItem("url");
  const key = builtIn ? SUPABASE_KEY : localStorage.getItem("key");
  if (!url || !key) return show("setup");
  db = supabase.createClient(url, key);
  const { data } = await db.auth.getSession();
  data.session ? enter() : show("login");
}

async function enter() {
  show("chat");
  $("tab").hidden = $("talk").hidden = $("gear").hidden = $("note").hidden = false;
  const { data, error } = await db.from("messages").select("role,content,image_path,created_at").order("id", { ascending: false }).limit(100);
  $("log").replaceChildren();
  if (error) return bubble(error.message, "");
  const paths = data.map((m) => m.image_path).filter(Boolean);
  const urls = {};
  if (paths.length) {
    const signed = await db.storage.from("photos").createSignedUrls(paths, 3600);
    signed.data?.forEach((s) => (urls[s.path] = s.signedUrl));
  }
  data.reverse().forEach((m) => {
    const d = bubble("", m.role, null, m.created_at);
    link(d, m.content);
    if (urls[m.image_path]) d.prepend(Object.assign(el("img", ""), { src: urls[m.image_path], alt: "Attached photo" }));
  });
  home(true);
}

async function saveFact(fact) {
  const { error } = await db.from("memories").insert({ fact });
  if (error) alert(error.message);
  return !error;
}

function propose(fact) {
  const card = bubble("Remember this?\n" + fact + "\n", "card");
  card.append(
    button("Save", async () => { if (await saveFact(fact)) card.textContent = "Saved: " + fact; }), " ",
    button("No", () => card.parentElement.remove()));
  card.scrollIntoView();
}

async function loadFacts() {
  const { data, error } = await db.from("memories").select("id,fact").order("id");
  if (error) return alert(error.message);
  $("facts").replaceChildren(...data.map((m) => {
    const box = el("div", "", "row");
    const input = Object.assign(el("textarea", ""), { value: m.fact, maxLength: 1000 });
    const run = async (query) => { const r = await query; r.error ? alert(r.error.message) : loadFacts(); };
    box.append(input,
      button("Save", () => run(db.from("memories").update({ fact: input.value.trim() }).eq("id", m.id))),
      button("Delete", () => confirm("Delete this fact?") && run(db.from("memories").delete().eq("id", m.id))));
    return box;
  }));
}

$("setup").onsubmit = (e) => {
  e.preventDefault();
  localStorage.setItem("url", $("url").value.trim());
  localStorage.setItem("key", $("key").value.trim());
  location.reload();
};
$("login").onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await db.auth.signInWithPassword({ email: $("email").value, password: $("pass").value });
  if (error) return alert(error.message);
  $("pass").value = "";
  enter();
};
$("out").onclick = async () => { await db.auth.signOut(); location.reload(); };
$("tab").onclick = () => {
  stopTalking();
  const toMemory = $("memory").hidden;
  show(toMemory ? "memory" : "chat");
  $("tab").textContent = toMemory ? "Chat" : "Planner";
  if (toMemory) { loadFacts(); loadPlanner(); }
};
$("add").onsubmit = async (e) => {
  e.preventDefault();
  const fact = $("fact").value.trim();
  if (fact && (await saveFact(fact))) { $("fact").value = ""; loadFacts(); }
};
$("send").onsubmit = async (e) => {
  e.preventDefault();
  const file = photo;
  const message = $("text").value.trim() || (file ? "Describe this photo." : "");
  if (!message || $("go").disabled) return;
  if (!talking) recognition?.stop();
  lastReply = "";
  $("go").disabled = $("clear").disabled = true;
  $("ask").hidden = true;
  $("text").value = "";
  setPhoto(null);
  const mine = bubble(message, "user", file && URL.createObjectURL(file));
  const wait = bubble("", "model");
  wait.innerHTML = '<span class="dots" role="status" aria-label="Thinking"><i></i><i></i><i></i></span>';
  let imagePath = null;
  try {
    if (file) {
      const blob = await shrink(file);
      const { data: { session } } = await db.auth.getSession();
      const path = `${session.user.id}/${crypto.randomUUID()}.jpg`;
      const up = await db.storage.from("photos").upload(path, blob, { contentType: "image/jpeg" });
      if (up.error) throw up.error;
      imagePath = path;
    }
    const { data, error } = await db.functions.invoke("chat", { body: { message, imagePath } });
    if (error) {
      const info = await error.context?.json?.().catch(() => null);
      throw new Error(info?.error || error.message);
    }
    link(wait, data.reply);
    if (data.plan?.length) proposePlan(data.plan);
    lastReply = data.reply;
    if (!talking && aloud) say(lastReply);
    wait.scrollIntoView({ block: "nearest" });
    data.memories.forEach(propose);
  } catch (err) {
    wait.textContent = err.message;
    $("text").value = message;
    setPhoto(file);
    mine.style.opacity = 0.5;
    if (imagePath) await db.storage.from("photos").remove([imagePath]);
  }
  $("go").disabled = $("clear").disabled = false;
};

let photo = null;
function setPhoto(file) {
  photo = file;
  $("chip").hidden = !file;
  $("name").textContent = file ? file.name : "";
  $("file").value = "";
}
$("attach").onclick = () => $("file").click();
$("file").onchange = () => setPhoto($("file").files[0] || null);
$("drop").onclick = () => setPhoto(null);

// Resize to 1280px JPEG: smaller upload, and location metadata is dropped.
async function shrink(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: img.width * scale, height: img.height * scale });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("Could not read photo"))), "image/jpeg", 0.85));
}

async function removePhotos() {
  const { data: { session } } = await db.auth.getSession();
  const bucket = db.storage.from("photos");
  while (true) {
    const { data, error } = await bucket.list(session.user.id, { limit: 100 });
    if (error) return error;
    if (!data.length) return null;
    const gone = await bucket.remove(data.map((f) => `${session.user.id}/${f.name}`));
    if (gone.error) return gone.error;
    if (!gone.data.length) return new Error("Photos could not be deleted");
  }
}

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null, talking = false, lastReply = "", audio = null, player = null, turn = 0;
function listen(onText, onEnd) {
  recognition = new Recognition();
  recognition.lang = $("lang").value;
  recognition.onresult = (e) => onText(e.results[0][0].transcript);
  recognition.onerror = (e) => {
    if (["no-speech", "aborted"].includes(e.error)) return;
    stopTalking();
    alert("Mic problem: " + e.error);
  };
  recognition.onend = () => { recognition = null; $("mic").setAttribute("aria-pressed", "false"); onEnd?.(); };
  recognition.start();
  $("mic").setAttribute("aria-pressed", "true");
}
$("mic").onclick = () => {
  if (!Recognition) return alert("Voice input isn’t supported here. Try Chrome.");
  if (recognition) return recognition.stop();
  hush();
  listen((t) => ($("text").value = ($("text").value + " " + t).trim()));
};

function hush() {
  turn++;
  window.speechSynthesis?.cancel();
  try { player?.stop(); } catch {}
}
const maleVoice = (lang) => speechSynthesis.getVoices().find((v) =>
  v.lang.replace("_", "-").startsWith(lang) && !/female/i.test(v.name) &&
  /\bmale\b|david|mark|guy|ryan|george|daniel|pradeep|bashkar/i.test(v.name));

// Speaks and resolves when finished: a male device voice, else free Gemini speech.
async function say(reply) {
  hush();
  const mine = turn;
  const text = reply.replace(/^[✓⏰⚠].*$/gm, "").replace(/https?:\/\/\S+/g, "").trim();
  if (!text) return;
  const lang = /[\u0980-\u09FF]/.test(text) ? "bn" : "en";
  const voice = window.speechSynthesis && maleVoice(lang);
  if (!voice) {
    try {
      const { data, error } = await db.functions.invoke("chat", { body: { action: "tts", text } });
      if (error) throw error;
      if (mine !== turn) return;
      audio ||= new AudioContext();
      await audio.resume();
      const bytes = Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0));
      let buffer;
      if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF") buffer = await audio.decodeAudioData(bytes.buffer);
      else {
        const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
        buffer = audio.createBuffer(1, pcm.length, 24000);
        buffer.getChannelData(0).set(Float32Array.from(pcm, (v) => v / 32768));
      }
      if (mine !== turn) return;
      player = audio.createBufferSource();
      player.buffer = buffer;
      player.connect(audio.destination);
      return await new Promise((done) => { player.onended = done; player.start(); });
    } catch (e) { console.warn("Online voice failed", e); }
  }
  if (!window.speechSynthesis || mine !== turn) return;
  await new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "bn" ? "bn-BD" : "en-US";
    if (voice) u.voice = voice;
    u.onend = u.onerror = done;
    speechSynthesis.speak(u);
  });
}

function converse() {
  if (!talking) return;
  let heard = "", quiet = converse.quiet || 0;
  $("state").textContent = "Listening…";
  listen((t) => (heard = t), async () => {
    if (!talking) return;
    if (!heard) {
      converse.quiet = quiet + 1;
      return converse.quiet < 3 ? converse() : stopTalking();
    }
    converse.quiet = 0;
    $("state").textContent = "Thinking…";
    $("text").value = heard;
    await $("send").onsubmit(new Event("submit"));
    if (!talking) return;
    if (!lastReply) return stopTalking();
    $("state").textContent = "Speaking…";
    await say(lastReply);
    converse();
  });
}
function stopTalking() {
  talking = false;
  converse.quiet = 0;
  $("voice").hidden = true;
  recognition?.abort();
  hush();
}
$("talk").onclick = () => {
  if (!Recognition) return alert("Voice chat isn’t supported here. Try Chrome.");
  if (talking || $("go").disabled) return;
  recognition?.abort();
  audio ||= new AudioContext();
  audio.resume();
  show("chat");
  $("tab").textContent = "Planner";
  home(false);
  talking = true;
  $("voice").hidden = false;
  setTimeout(converse, 250);
};
$("stop").onclick = stopTalking;

let aloud = localStorage.getItem("aloud") === "1";
$("aloud").setAttribute("aria-pressed", aloud);
$("aloud").onclick = () => {
  aloud = !aloud;
  localStorage.setItem("aloud", aloud ? "1" : "0");
  $("aloud").setAttribute("aria-pressed", aloud);
  if (!aloud) hush();
};
$("lang").value = localStorage.getItem("lang") || "en-US";
$("lang").onchange = () => localStorage.setItem("lang", $("lang").value);

$("clear").onclick = () => { $("ask").hidden = false; $("no").focus(); };
$("no").onclick = () => { $("ask").hidden = true; };
$("yes").onclick = async () => {
  const send = $("go");
  $("yes").disabled = send.disabled = true;
  let error = await removePhotos();
  if (!error) ({ error } = await db.from("messages").delete().gt("id", 0));
  $("yes").disabled = send.disabled = false;
  $("ask").hidden = true;
  if (error) return alert("Could not clear history: " + error.message);
  $("log").replaceChildren();
  $("settings").close();
  home(true);
};

$("gear").onclick = () => { $("ask").hidden = true; $("settings").showModal(); };
$("close").onclick = () => $("settings").close();
$("brand").onclick = () => {
  if ($("tab").hidden) return;
  show("chat");
  $("tab").textContent = "Planner";
  home(true);
};
$("resume").onclick = () => home(false);
document.querySelectorAll("[data-ask],[data-fill]").forEach((b) => (b.onclick = () => {
  if ($("go").disabled) return;
  $("text").value = b.dataset.ask || b.dataset.fill;
  b.dataset.ask ? $("send").requestSubmit() : $("text").focus();
}));

function proposePlan(plan) {
  const card = bubble("Save this plan? It replaces any plan on the same days.\n\n" + plan.map((p) => p.day + "\n" + p.body).join("\n\n") + "\n", "card");
  card.append(button("Save", async () => {
    const { error } = await db.from("plans").upsert(plan.map(({ day, body }) => ({ day, body })), { onConflict: "user_id,day" });
    if (error) return alert(error.message);
    card.textContent = "Plan saved. Open Planner to edit it.";
  }), " ", button("No", () => card.parentElement.remove()));
}

async function loadPlanner() {
  const run = async (q) => { const r = await q; r.error ? alert(r.error.message) : loadPlanner(); };
  const p = await db.from("plans").select("id,day,body").order("day");
  const r = await db.from("reminders").select("id,body,due_at").eq("sent", false).order("due_at");
  if (p.error || r.error) return alert((p.error || r.error).message);
  $("plans").replaceChildren(...p.data.map((x) => {
    const box = el("div", "", "row");
    const input = Object.assign(el("textarea", ""), { value: x.body });
    box.append(el("strong", x.day), input,
      button("Save", () => run(db.from("plans").update({ body: input.value }).eq("id", x.id))),
      button("Delete", () => confirm("Delete this plan?") && run(db.from("plans").delete().eq("id", x.id))));
    return box;
  }));
  const f = await db.from("followups").select("id,task").eq("done", false).order("ask_at");
  $("followups").replaceChildren(...(f.data ?? []).map((x) => {
    const box = el("div", "", "row");
    box.append(el("span", x.task),
      button("Done", () => run(db.from("followups").update({ done: true }).eq("id", x.id))),
      button("Delete", () => run(db.from("followups").delete().eq("id", x.id))));
    return box;
  }));
  $("reminders").replaceChildren(...r.data.map((x) => {
    const box = el("div", "", "row");
    box.append(el("span", new Date(x.due_at).toLocaleString() + ": " + x.body),
      button("Delete", () => run(db.from("reminders").delete().eq("id", x.id))));
    return box;
  }));
}

$("notify").onclick = async () => {
  try {
    if ((await Notification.requestPermission()) !== "granted") throw new Error("Permission not granted");
    const reg = await navigator.serviceWorker.ready;
    const { data, error } = await db.functions.invoke("chat", { body: { action: "vapid" } });
    if (error || !data.key) throw new Error("VAPID_PUBLIC_KEY is missing");
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: data.key });
    const saved = await db.from("push_subs").upsert({ endpoint: sub.endpoint, sub: sub.toJSON() });
    if (saved.error) throw saved.error;
    alert("Notifications are on for this device.");
  } catch (e) { alert("Could not enable notifications: " + e.message); }
};

let weatherText = "";
function tick() {
  $("live").textContent = "Dhaka " + new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", hour: "2-digit", minute: "2-digit" }) + weatherText;
}
async function loadWeather() {
  try {
    const r = await (await fetch("https://api.open-meteo.com/v1/forecast?latitude=23.81&longitude=90.41&current=temperature_2m")).json();
    weatherText = ` · ${Math.round(r.current.temperature_2m)}°C (Open-Meteo)`;
  } catch { weatherText = ""; }
  tick();
}
tick(); loadWeather();
setInterval(tick, 15000); setInterval(loadWeather, 900000);

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
start();
