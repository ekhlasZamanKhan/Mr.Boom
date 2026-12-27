// Google connection and confirmation cards. No Google tokens ever reach the browser.
const google = async (body) => {
  const { data, error } = await db.functions.invoke("google", { body });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || error.message);
  return data;
};
let connected = false;
$("gear").addEventListener("click", async () => {
  try {
    connected = (await google({ action: "status" })).connected;
    $("google").textContent = connected ? "Disconnect Google" : "Connect Google";
  } catch (e) { $("google").textContent = "Connect Google"; }
});
$("google").onclick = async () => {
  try {
    if (!connected) return location.assign((await google({ action: "url" })).url);
    await google({ action: "disconnect" });
    connected = false;
    $("google").textContent = "Connect Google";
  } catch (e) { alert("Google: " + e.message); }
};
// The card shows the stored action itself, not the AI's description of it.
function confirmCard({ id, payload: p }) {
  const title = { event_add: "Add event", event_update: "Change event", event_delete: "Delete event", draft: "Create Gmail draft (not sent)" }[p.type];
  const lines = [["Current", p.current], ["Title", p.title], ["Start", p.start], ["End", p.end], ["To", p.to], ["Subject", p.subject], ["Message", p.body]]
    .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
  const card = bubble(`${title}?\n${lines.join("\n")}\n`, "card");
  const ok = button("Confirm", async () => {
    ok.disabled = true;
    try { card.textContent = (await google({ action: "confirm", id })).message; }
    catch (e) { card.textContent = "Not done: " + e.message; }
  });
  card.append(ok, " ", button("Cancel", async () => { await db.from("pending_actions").delete().eq("id", id); card.parentElement.remove(); }));
}
