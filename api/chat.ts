import { createSession } from "../src/agent.js";
import { handleApi } from "../src/http-api.js";

interface ApiRequest { method?: string; url?: string; body?: Record<string, unknown>; }
interface ApiResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
}

const session = createSession();

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    const url = new URL(req.url ?? "/api/chat", "http://localhost");
    const pathname = url.pathname === "/api/chat" || url.pathname.startsWith("/api/")
      ? url.pathname : "/api/chat";
    const out = await handleApi(session, req.method ?? "GET", pathname, url.searchParams, req.body ?? {});
    return res.status(out.status).json(out.body);
  } catch (err) {
    return res.status(500).json({ error: (err as Error).message });
  }
}
