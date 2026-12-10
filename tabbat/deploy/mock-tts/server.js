// Minimal stand-in for Kokoro-FastAPI, for testing only: a voice list and a short tone as "speech".
const http = require("http");
function tone(seconds = 1.2, hz = 220) {
  const rate = 16000, n = Math.floor(rate * seconds), data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 8000 * Math.min(1, i / 800, (n - i) / 800)), i * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
const WAV = tone();
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url === "/health") return res.end('{"status":"healthy"}');
    if (req.url === "/v1/audio/voices") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ voices: ["af_heart", "af_bella", "am_michael", "bf_emma", "bm_george", "af_v0bella", "em_santa"].map((id) => ({ id, name: id })), default_voice: "af_heart" })); }
    if (req.url === "/v1/audio/speech" && req.method === "POST") { res.setHeader("content-type", "audio/wav"); return res.end(WAV); }
    res.statusCode = 404; res.end();
  });
}).listen(Number(process.env.PORT || 8880));
