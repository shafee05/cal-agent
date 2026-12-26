import type { AgentSession } from "./agent.js";
import { buildTools } from "./tools.js";
import { isValidDateStr, now, toDateStr, toTimeStr, weekdayName } from "./time.js";

export interface ApiResult { status: number; body: unknown; }

const tools = new Map(buildTools().map((t) => [t.name, t]));

function state(session: AgentSession, date: string) {
  const bookings = session.store.listBookings();
  return {
    ok: true,
    mode: process.env.OPENAI_API_KEY ? "llm" : "fallback",
    now: { date: toDateStr(now()), time: toTimeStr(now()), weekday: weekdayName(now()) },
    date,
    slots: session.store.availableSlots(date),
    bookings,
    dayBookings: bookings.filter((b) => b.date === date),
  };
}

export async function handleApi(
  session: AgentSession,
  method: string,
  pathname: string,
  query: URLSearchParams,
  body: Record<string, unknown>,
): Promise<ApiResult> {
  const today = toDateStr(now());
  const date = String(query.get("date") ?? body.date ?? today);
  if (method === "GET" && pathname === "/api/health") {
    return { status: 200, body: { ok: true, service: "cal-agent", mode: process.env.OPENAI_API_KEY ? "llm" : "fallback", now: state(session, today).now } };
  }
  if (method === "GET" && (pathname === "/api/state" || pathname === "/api/slots")) {
    if (!isValidDateStr(date)) return { status: 400, body: { error: "date must be YYYY-MM-DD" } };
    return { status: 200, body: state(session, date) };
  }
  if (method === "GET" && pathname === "/api/bookings") {
    return { status: 200, body: { ok: true, bookings: session.store.listBookings() } };
  }
  if (method === "POST" && pathname === "/api/chat") {
    const message = String(body.message ?? "").trim();
    if (!message) return { status: 400, body: { error: "message is required" } };
    const out = await session.run(message);
    return { status: 200, body: { reply: out.reply, bookings: out.bookings, usedLlm: out.usedLlm, toolCalls: out.toolCalls.map((c) => ({ name: c.name, ok: c.result.ok })), state: state(session, isValidDateStr(date) ? date : today) } };
  }
  if (method === "POST" && pathname === "/api/book") {
    const result = tools.get("bookSlot")!.execute(
      { date: body.date, time: body.time, title: body.title, attendee: body.attendee },
      { store: session.store },
    );
    return { status: result.ok ? 201 : 409, body: { ok: result.ok, message: result.message, booking: result.data ?? null, state: state(session, isValidDateStr(String(body.date)) ? String(body.date) : today) } };
  }
  if (method === "POST" && pathname === "/api/cancel") {
    const result = tools.get("cancelBooking")!.execute({ id: body.id }, { store: session.store });
    return { status: result.ok ? 200 : 404, body: { ok: result.ok, message: result.message, booking: result.data ?? null, state: state(session, isValidDateStr(date) ? date : today) } };
  }
  return { status: 404, body: { error: "Not found" } };
}
