// Android app extras. Does nothing in a normal browser.
if (window.Capacitor?.isNativePlatform()) {
  const { Boom, Browser, LocalNotifications, BackgroundGeolocation } = Capacitor.Plugins;

  // Android's WebView has no speech recognition, so provide it natively.
  window.SpeechRecognition = class {
    start() {
      Boom.listen({ lang: this.lang })
        .then(({ text }) => text && this.onresult?.({ results: [[{ transcript: text }]] }))
        .catch((e) => this.onerror?.({ error: e.message }))
        .finally(() => this.onend?.());
    }
    stop() { Boom.stopListen(); }
    abort() { Boom.stopListen(); }
  };

  addEventListener("load", () => {
    // Schedule alarms on the phone, so they ring with the app closed.
    let syncing = false;
    async function sync() {
      if (syncing || !db) return;
      syncing = true;
      try {
        const now = new Date().toISOString();
        const [r, f, p] = await Promise.all([
          db.from("reminders").select("id,body,due_at").eq("sent", false).gt("due_at", now).limit(40),
          db.from("followups").select("id,task,ask_at").eq("done", false).gt("ask_at", now).limit(20),
          db.from("plans").select("day,body").gte("day", now.slice(0, 10)).order("day").limit(7),
        ]);
        if (r.error || f.error || p.error) return;
        const make = (id, title, body, at) => ({ id, title, body, schedule: { at: at.toISOString(), allowWhileIdle: true } });
        const list = [
          ...r.data.map((x) => make(x.id, "Mr. Boom reminder", x.body, new Date(x.due_at))),
          ...f.data.map((x) => make(1000000 + x.id, "Mr. Boom check-in", `Did you do this: ${x.task}?`, new Date(x.ask_at))),
          ...p.data.map((x, i) => make(2000000 + i, "Today’s plan", x.body, new Date(x.day + "T07:00:00+06:00"))),
        ].filter((n) => new Date(n.schedule.at) > new Date());
        const old = await LocalNotifications.getPending();
        if (old.notifications.length) await LocalNotifications.cancel(old);
        if (list.length) await LocalNotifications.schedule({ notifications: list });
      } finally { syncing = false; }
    }
    let timer;
    new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(sync, 4000); })
      .observe($("log"), { childList: true, subtree: true });
    setInterval(sync, 120000);

    $("notify").onclick = async () => {
      const { display } = await LocalNotifications.requestPermissions();
      if (display !== "granted") return alert("Allow notifications for Mr. Boom in Android settings.");
      await sync();
      alert("Reminders are on for this phone.");
    };
    $("google").onclick = async () => {
      try {
        if (!connected) {
          await Browser.open({ url: (await google({ action: "url" })).url });
          return $("settings").close();
        }
        await google({ action: "disconnect" });
        connected = false;
        $("google").textContent = "Connect Google";
      } catch (e) { alert("Google: " + e.message); }
    };

    const toggle = (label) => {
      const b = document.createElement("button");
      b.textContent = label;
      $("out").before(b);
      return b;
    };
    const mark = (b, name, on) => { b.textContent = `${name}: ${on ? "on" : "off"}`; b.setAttribute("aria-pressed", on); };

    const wake = toggle("Wake word: off");
    async function checkWake() {
      const s = await Boom.status();
      mark(wake, "Wake word", s.running);
      if (s.woke && !$("talk").hidden) $("talk").click();
    }
    wake.onclick = async () => {
      const on = wake.getAttribute("aria-pressed") !== "true";
      if (on && !confirm("Mr. Boom will listen for “Hey Mr. Boom” while the app is in the background. Allow the microphone, notifications and “display over other apps”.")) return;
      try {
        if (on) await LocalNotifications.requestPermissions();
        await Boom.wake({ on });
        mark(wake, "Wake word", on);
      } catch (e) { alert(e.message); }
    };

    const place = toggle("Background location: off");
    let watcher = null, last = 0;
    async function startLocation() {
      watcher = await BackgroundGeolocation.addWatcher(
        { backgroundTitle: "Mr. Boom location is on", backgroundMessage: "Turn it off in Settings.", requestPermissions: true, stale: false, distanceFilter: 100 },
        async (pos, error) => {
          if (error) return alert("Location permission is needed. Enable it in Android settings.");
          if (!pos || !db || Date.now() - last < 60000) return;
          last = Date.now();
          await db.from("locations").upsert({ lat: pos.latitude, lng: pos.longitude, at: new Date().toISOString() });
          sync();
        });
      mark(place, "Background location", true);
    }
    place.onclick = async () => {
      if (watcher) {
        await BackgroundGeolocation.removeWatcher({ id: watcher });
        watcher = null;
        localStorage.removeItem("place");
        await db.from("locations").delete().not("user_id", "is", null);
        return mark(place, "Background location", false);
      }
      if (!confirm("Mr. Boom will save your latest location, even in the background, and share it with the AI. Allow location?")) return;
      await LocalNotifications.requestPermissions();
      localStorage.setItem("place", "1");
      startLocation();
    };
    if (localStorage.getItem("place")) startLocation();

    document.addEventListener("visibilitychange", () => { if (!document.hidden) { checkWake(); sync(); } });
    setTimeout(() => { checkWake(); sync(); }, 2500);
  });
}
