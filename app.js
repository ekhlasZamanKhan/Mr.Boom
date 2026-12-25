const $ = (id) => document.getElementById(id);
const show = (id) => ["setup", "login", "chat", "memory"].forEach((v) => ($(v).hidden = v !== id));
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || "" });
const bubble = (text, cls) => {
  const d = el("div", text, "msg " + cls);
  $("log").append(d);
  d.scrollIntoView();
  return d;
};
const button = (label, fn) => Object.assign(el("button", label), { onclick: fn });
let db;

async function start() {
  const url = localStorage.getItem("url"), key = localStorage.getItem("key");
  if (!url || !key) return show("setup");
  db = supabase.createClient(url, key);
  const { data } = await db.auth.getSession();
  data.session ? enter() : show("login");
}

async function enter() {
  show("chat");
  $("tab").hidden = $("out").hidden = $("note").hidden = false;
  const { data, error } = await db.from("messages").select("role,content").order("id", { ascending: false }).limit(100);
  $("log").replaceChildren();
  if (error) return bubble(error.message, "");
  data.reverse().forEach((m) => bubble(m.content, m.role));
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
  const message = $("text").value.trim();
  const send = e.target.querySelector("button");
  if (!message || send.disabled) return;
  send.disabled = $("clear").disabled = true;
  $("ask").hidden = true;
  $("text").value = "";
  const mine = bubble(message, "user");
  const wait = bubble("Thinking…", "model");
  const { data, error } = await db.functions.invoke("chat", { body: { message } });
  if (error) {
    const info = await error.context?.json?.().catch(() => null);
    wait.textContent = info?.error || error.message;
    $("text").value = message;
    mine.style.opacity = 0.5;
  } else {
    wait.textContent = data.reply;
    data.memories.forEach(propose);
  }
  send.disabled = $("clear").disabled = false;
};

$("clear").onclick = () => { $("ask").hidden = false; $("no").focus(); };
$("no").onclick = () => { $("ask").hidden = true; };
$("yes").onclick = async () => {
  const send = $("send").querySelector("button");
  $("yes").disabled = send.disabled = true;
  const { error } = await db.from("messages").delete().gt("id", 0);
  $("yes").disabled = send.disabled = false;
  $("ask").hidden = true;
  if (error) return bubble("Could not clear history: " + error.message, "");
  $("log").replaceChildren();
};

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
start();
