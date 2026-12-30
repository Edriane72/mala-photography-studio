// Cloudflare Pages Function. Secrets stay here; the browser only ever talks to /api/inquire.
import { z } from "zod";

export interface Env {
  RESEND_API_KEY?: string;
  INQUIRY_TO?: string;
  WEB3FORMS_ACCESS_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

const clean = (v: string) => v.replace(/<[^>]*>/g, "").replace(/[<>]/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim();
const line = (min: number, max: number) => z.string().max(max).transform((v) => clean(v).replace(/\s+/g, " ")).pipe(z.string().min(min));

export const Inquiry = z.object({
  occasion: z.enum(["wedding", "debut", "brand", "post"]),
  package: line(3, 600),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  venue: line(2, 120),
  name: line(2, 80),
  contact: line(6, 120),
  note: z.string().max(1000).transform(clean).default(""),
  company: z.string().max(0).optional(), // honeypot
  elapsed: z.number().int().min(2500),
  turnstile: z.string().max(4096).optional(),
}).strict();

const LIMIT = 3, WINDOW = 10 * 60_000;
// Per-isolate memory: a first line of defence. Add a Cloudflare rate-limiting rule for a hard global cap.
const hits = new Map<string, number[]>();
export function limited(ip: string, now = Date.now()) {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) return true;
  hits.set(ip, [...recent, now]);
  if (hits.size > 5000) hits.clear();
  return false;
}

const reply = (status: number, ok: boolean) =>
  new Response(JSON.stringify({ ok }), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

export async function handle(request: Request, env: Env, ip: string): Promise<Response> {
  if (request.method !== "POST") return reply(405, false);
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return reply(403, false);
  if (limited(ip)) return reply(429, false);

  const raw = await request.text();
  if (raw.length > 10_000) return reply(413, false);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return reply(400, false); }
  const parsed = Inquiry.safeParse(body);
  if (!parsed.success) return reply(400, false);
  const q = parsed.data;

  if (env.TURNSTILE_SECRET_KEY) {
    const check = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: q.turnstile ?? "", remoteip: ip }),
    }).then((r) => r.json() as Promise<{ success: boolean }>).catch(() => ({ success: false }));
    if (!check.success) return reply(400, false);
  }

  const subject = `Date inquiry: ${q.name} · ${q.date}`;
  const message = [`Occasion: ${q.occasion}`, `Package: ${q.package}`, `Date: ${q.date}`, `Venue: ${q.venue}`, `Name: ${q.name}`, `Contact: ${q.contact}`, q.note && `Notes: ${q.note}`].filter(Boolean).join("\n");

  let sent: Response;
  if (env.RESEND_API_KEY && env.INQUIRY_TO) {
    sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "MALA website <onboarding@resend.dev>", to: [env.INQUIRY_TO], subject, text: message }),
    });
  } else if (env.WEB3FORMS_ACCESS_KEY) {
    sent = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ access_key: env.WEB3FORMS_ACCESS_KEY, subject, from_name: "MALA website", message }),
    });
  } else {
    return reply(503, false); // nothing configured: never pretend the message was delivered
  }
  return sent.ok ? reply(200, true) : reply(502, false);
}

export const onRequest = (ctx: { request: Request; env: Env }) =>
  handle(ctx.request, ctx.env, ctx.request.headers.get("CF-Connecting-IP") ?? "unknown");
