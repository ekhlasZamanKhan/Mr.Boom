const $ = (id) => document.getElementById(id);
const show = (id) => ["setup", "login", "chat", "memory"].forEach((v) => ($(v).hidden = v !== id));
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || "" });
const bubble = (text, cls, img) => {
  const d = el("div", text, "msg " + cls);
  if (img) d.prepend(Object.assign(el("img", ""), { src: img, alt: "Attached photo" }));
  $("log").append(d);
  d.scrollIntoView();
  return d;
};
const button = (label, fn) => Object.assign(el("button", label), { onclick: fn });
let db;

async function start() {
  // Safe to be public: data is protected by login and Row Level Security.
  const url = "https://lukohkxttlsmdoipegog.supabase.co", key = "sb_publishable_pIkS8cLqaMc17cRqRylwow_tD8-3yuO";
  $("reset").hidden = true;
  db = supabase.createClient(url, key);
  const { data } = await db.auth.getSession();
  data.session ? enter() : show("login");
}

async function enter() {
  show("chat");
  $("tab").hidden = $("out").hidden = $("note").hidden = false;
  const { data, error } = await db.from("messages").select("role,content,image_path").order("id", { ascending: false }).limit(100);
  $("log").replaceChildren();
  if (error) return bubble(error.message, "");
  const paths = data.map((m) => m.image_path).filter(Boolean);
  const urls = {};
  if (paths.length) {
    const signed = await db.storage.from("photos").createSignedUrls(paths, 3600);
    signed.data?.forEach((s) => (urls[s.path] = s.signedUrl));
  }
  data.reverse().forEach((m) => bubble(m.content, m.role, urls[m.image_path]));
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
    button("No", () => card.remove()));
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
$("reset").onclick = () => { localStorage.clear(); location.reload(); };
$("login").onsubmit = async (e) => {
  e.preventDefault();
  const { error } = await db.auth.signInWithPassword({ email: $("email").value, password: $("pass").value });
  if (error) return alert(error.message);
  $("pass").value = "";
  enter();
};
$("out").onclick = async () => { await db.auth.signOut(); location.reload(); };
$("tab").onclick = () => {
  const toMemory = $("memory").hidden;
  show(toMemory ? "memory" : "chat");
  $("tab").textContent = toMemory ? "Chat" : "Memory";
  if (toMemory) loadFacts();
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
  recognition?.stop();
  $("go").disabled = $("clear").disabled = true;
  $("ask").hidden = true;
  $("text").value = "";
  setPhoto(null);
  const mine = bubble(message, "user", file && URL.createObjectURL(file));
  const wait = bubble("Thinking…", "model");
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
    wait.textContent = data.reply;
    speak(data.reply);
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
let recognition = null;
$("mic").onclick = () => {
  if (!Recognition) return alert("Voice input isn’t supported here. Try Chrome.");
  if (recognition) return recognition.stop();
  window.speechSynthesis?.cancel();
  recognition = new Recognition();
  recognition.lang = $("lang").value;
  recognition.onresult = (e) => ($("text").value = ($("text").value + " " + e.results[0][0].transcript).trim());
  recognition.onerror = (e) => alert("Mic problem: " + e.error);
  recognition.onend = () => { recognition = null; $("mic").setAttribute("aria-pressed", "false"); };
  recognition.start();
  $("mic").setAttribute("aria-pressed", "true");
};

let aloud = localStorage.getItem("aloud") === "1";
$("aloud").setAttribute("aria-pressed", aloud);
$("aloud").onclick = () => {
  aloud = !aloud;
  localStorage.setItem("aloud", aloud ? "1" : "0");
  $("aloud").setAttribute("aria-pressed", aloud);
  if (!aloud) window.speechSynthesis?.cancel();
};
function speak(text) {
  if (!aloud || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = /[\u0980-\u09FF]/.test(text) ? "bn-BD" : "en-US";
  speechSynthesis.speak(u);
}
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
  if (error) return bubble("Could not clear history: " + error.message, "");
  $("log").replaceChildren();
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
start();
