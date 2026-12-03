// Minimal OpenAI-compatible stand-in for llama-server, for testing only.
// Returns a valid dashboard plan or debunk draft depending on the requested schema.
const http = require("http");
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/health") return res.end('{"status":"ok"}');
    if (process.env.API_KEY && req.headers.authorization !== `Bearer ${process.env.API_KEY}`) { res.statusCode = 401; return res.end("{}"); }
    const b = JSON.parse(body || "{}");
    const schema = b.response_format?.json_schema?.name;
    const content = schema === "debunk_draft"
      ? { claim: "Mock claim", rating: "missing-context", summaryEn: "Mock draft from the stand-in model.", reply: { en: "Mock reply.", pcm: "Mock reply.", ha: "Mock reply." } }
      : { title: "Overview", summary: "What voters were told.", widgets: [
          { title: "Messages checked", dataset: "checks", groupBy: [], outcome: "any", channel: "any", lang: "any" },
          { title: "Answers given", dataset: "checks", groupBy: ["outcome"], outcome: "any", channel: "any", lang: "any" } ] };
    res.end(JSON.stringify({ model: "mock-llm", choices: [{ message: { role: "assistant", content: JSON.stringify(content) } }] }));
  });
}).listen(8080);
