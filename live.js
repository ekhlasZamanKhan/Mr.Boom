// Camera and real-time voice (Gemini Live). The API key stays in the Edge Function.
let cam = null, facing = "environment", frames = null, live = null;

async function openCamera() {
  closeCamera();
  try {
    cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
  } catch (e) { return alert("Camera problem: " + e.message); }
  $("video").srcObject = cam;
  $("video").classList.toggle("mirror", facing === "user");
  await $("video").play();
  $("cam").hidden = false;
  home(false);
  frames = setInterval(() => live?.ready && sendFrame(), 1000);
}
function closeCamera() {
  clearInterval(frames);
  cam?.getTracks().forEach((t) => t.stop());
  cam = null;
  $("cam").hidden = true;
}
function grab() {
  const v = $("video");
  const scale = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight));
  const c = Object.assign(document.createElement("canvas"), { width: v.videoWidth * scale, height: v.videoHeight * scale });
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  return c;
}
const transmit = (msg) => live?.ws.readyState === 1 && live.ws.send(JSON.stringify(msg));
const sendFrame = () => $("video").videoWidth &&
  transmit({ realtimeInput: { video: { data: grab().toDataURL("image/jpeg", 0.7).split(",")[1], mimeType: "image/jpeg" } } });

$("camera").onclick = openCamera;
$("shut").onclick = closeCamera;
$("flip").onclick = () => { facing = facing === "user" ? "environment" : "user"; openCamera(); };
$("snap").onclick = () => {
  if (!$("video").videoWidth) return;
  if (live?.ready) {
    sendFrame();
    return transmit({ realtimeInput: { text: "Look at what the camera shows now and tell me about it." } });
  }
  grab().toBlob((b) => {
    setPhoto(new File([b], "camera.jpg", { type: "image/jpeg" }));
    closeCamera();
    $("text").focus();
  }, "image/jpeg", 0.85);
};

const setState = (text) => ($("state").textContent = text);
// The orb follows the status text, in both live and basic voice chat.
new MutationObserver(() => {
  const t = $("state").textContent;
  $("voice").dataset.state = /Think|Connect/.test(t) ? "thinking" : /Speak/.test(t) ? "speaking" : "listening";
}).observe($("state"), { childList: true });

function silence(s) {
  s.playing.forEach((p) => { try { p.stop(); } catch {} });
  s.playing = [];
  s.next = 0;
}
function play(s, b64) {
  const pcm = new Int16Array(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
  const buffer = s.out.createBuffer(1, pcm.length, 24000);
  buffer.getChannelData(0).set(Float32Array.from(pcm, (v) => v / 32768));
  const src = s.out.createBufferSource();
  src.buffer = buffer;
  if (!s.analyser) {
    s.analyser = s.out.createAnalyser();
    s.analyser.fftSize = 512;
    s.analyser.connect(s.out.destination);
    lipSync(s.analyser, () => live === s);
  }
  src.connect(s.analyser);
  s.next = Math.max(s.next, s.out.currentTime + 0.03);
  src.start(s.next);
  s.next += buffer.duration;
  s.playing.push(src);
  setState("Speaking…");
  src.onended = () => {
    s.playing = s.playing.filter((p) => p !== src);
    if (live === s && !s.playing.length) setState("Listening…");
  };
}

function startMic(s) {
  const node = s.input.createScriptProcessor(2048, 1, 1);
  node.onaudioprocess = (e) => {
    const pcm = Int16Array.from(e.inputBuffer.getChannelData(0), (v) => Math.max(-1, Math.min(1, v)) * 32767);
    transmit({ realtimeInput: { audio: { data: btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))), mimeType: "audio/pcm;rate=16000" } } });
  };
  s.input.createMediaStreamSource(s.mic).connect(node);
  node.connect(s.input.destination);
}

async function onLive(s, m) {
  if (m.setupComplete) {
    s.ready = true;
    setState("Listening…");
    return startMic(s);
  }
  for (const call of m.toolCall?.functionCalls ?? []) {
    s.tool = true;
    setState("Thinking…");
    const { data, error } = await db.functions.invoke("chat", { body: { message: String(call.args.request).slice(0, 4000) } });
    const result = error ? "Failed. Nothing was confirmed as saved." : data.reply;
    if (!error) { link(bubble("", "model"), data.reply); data.pending?.forEach(confirmCard); }
    transmit({ toolResponse: { functionResponses: [{ id: call.id, name: call.name, response: { result } }] } });
  }
  const c = m.serverContent;
  if (!c) return;
  if (c.interrupted) { silence(s); setState("Listening…"); }
  s.said += c.inputTranscription?.text ?? "";
  if (c.inputTranscription && isDhap(s.said)) mood("wince");
  s.answer += c.outputTranscription?.text ?? "";
  c.modelTurn?.parts?.forEach((p) => p.inlineData && play(s, p.inlineData.data));
  if (c.turnComplete) {
    const said = s.said.trim(), answer = s.answer.trim();
    // Tool turns are already saved by the chat function.
    if (!s.tool && said && answer) {
      bubble(said, "user");
      bubble(answer, "model");
      await db.from("messages").insert([{ role: "user", content: said }, { role: "model", content: answer }]);
    }
    if (answer) s.tool = false;
    s.said = s.answer = "";
  }
}

function stopLive() {
  const s = live;
  if (!s) return;
  live = null;
  s.ws?.close();
  s.mic?.getTracks().forEach((t) => t.stop());
  silence(s);
  s.input.close();
  s.out.close();
}

const basicTalk = $("talk").onclick, basicStop = stopTalking;
stopTalking = () => { stopLive(); basicStop(); closeCamera(); };
$("stop").onclick = () => stopTalking();
$("talk").onclick = async () => {
  if (live || talking || $("go").disabled) return;
  recognition?.abort();
  hush();
  const s = (live = { input: new AudioContext({ sampleRate: 16000 }), out: new AudioContext(), playing: [], next: 0, said: "", answer: "" });
  show("chat");
  home(false);
  $("voice").hidden = false;
  setState("Connecting…");
  const fail = (why) => {
    if (live !== s) return;
    console.warn("Live voice:", why);
    const wasReady = s.ready;
    stopLive();
    $("voice").hidden = true;
    if (wasReady) return alert("Voice chat ended. Tap the voice button to reconnect.");
    alert("Live voice is unavailable, so basic voice chat is starting.");
    basicTalk();
  };
  try {
    s.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const { data, error } = await db.functions.invoke("chat", { body: { action: "live" } });
    if (error || !data.token) throw error || new Error("No token");
    if (live !== s) return s.mic.getTracks().forEach((t) => t.stop());
    s.ws = new WebSocket("wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=" + data.token);
    s.ws.binaryType = "arraybuffer";
    s.ws.onopen = () => s.ws.send(JSON.stringify({ setup: {
      model: "models/" + data.model,
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Charon" } } } },
      systemInstruction: { parts: [{ text: data.system }] },
      tools: [{ functionDeclarations: [{ name: "ask_boom", description: "Save, change, delete or look up the user's data, or search the web.",
        parameters: { type: "OBJECT", properties: { request: { type: "STRING" } }, required: ["request"] } }] }],
      inputAudioTranscription: {}, outputAudioTranscription: {},
    } }));
    s.ws.onmessage = (e) => onLive(s, JSON.parse(typeof e.data === "string" ? e.data : new TextDecoder().decode(e.data)));
    s.ws.onclose = (e) => fail(e.code + " " + e.reason);
  } catch (e) { fail(e.message); }
};
