import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createSession } from "./agent.js";
import { handleApi } from "./http-api.js";

const PORT = Number(process.env.PORT ?? 3000);
const session = createSession();
const publicDir = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "public");

const server = createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url ?? "/", "http://localhost");
  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
    const file = join(publicDir, "index.html");
    if (!existsSync(file)) { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("public/index.html not found."); return; }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    createReadStream(file).pipe(res);
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf-8");
        const out = await handleApi(session, req.method ?? "GET", url.pathname, url.searchParams, raw ? JSON.parse(raw) : {});
        res.writeHead(out.status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(out.body));
      } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: (err as Error).message }));
      }
    });
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, () => {
  console.log(`cal-agent demo running at http://localhost:${PORT}`);
  console.log(process.env.OPENAI_API_KEY ? "LLM: enabled (OPENAI_API_KEY set)" : "LLM: not configured — using the rule-based fallback planner");
});
