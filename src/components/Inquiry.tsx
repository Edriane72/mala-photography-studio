import { useEffect, useRef, useState } from "preact/hooks";
import { OCCASION_LABELS, getBooking, setBooking, subscribe, summary, type Booking } from "../lib/booking";
import { OCCASIONS } from "../lib/params";
import { site, url } from "../lib/site";

type Status = "idle" | "sending" | "sent" | "failed";

export default function Inquiry({ turnstileKey }: { turnstileKey: string }) {
  const [b, setB] = useState<Booking>(getBooking());
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const started = useRef(Date.now());
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => subscribe(setB), []);
  useEffect(() => {
    if (!turnstileKey) return;
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
    s.async = true;
    document.head.append(s);
  }, []);

  const message = () => {
    const d = new FormData(form.current!);
    const get = (k: string) => String(d.get(k) || "").trim();
    return [
      "Hello MÁLA! I'd like to check a date.",
      `Occasion: ${OCCASION_LABELS[b.occasion]}`,
      `Package: ${summary(b)}`,
      get("date") && `Date: ${get("date")}`,
      get("venue") && `Venue / city: ${get("venue")}`,
      get("name") && `Name: ${get("name")}`,
      get("contact") && `Contact: ${get("contact")}`,
      get("note") && `Notes: ${get("note")}`,
    ].filter(Boolean).join("\n");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message());
      setToast("Details copied. Paste them into the chat.");
    } catch {
      setToast("Could not copy automatically. Type your date in the chat.");
    }
  };
  const messenger = () => { window.open(site.messenger, "_blank", "noopener"); void copy(); };
  const whatsapp = () => window.open(`${site.whatsapp}?text=${encodeURIComponent(message())}`, "_blank", "noopener");

  async function submit(e: Event) {
    e.preventDefault();
    setStatus("sending");
    setError("");
    const d = new FormData(form.current!);
    try {
      const res = await fetch("/api/inquire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasion: b.occasion,
          package: summary(b),
          date: d.get("date"),
          venue: d.get("venue"),
          name: d.get("name"),
          contact: d.get("contact"),
          note: d.get("note"),
          company: d.get("company"),
          elapsed: Date.now() - started.current,
          turnstile: d.get("cf-turnstile-response") || undefined,
        }),
      });
      if (res.ok) return setStatus("sent");
      setError(res.status === 429 ? "Too many tries. Please wait ten minutes, or message us directly." : res.status === 400 ? "Please check your details and try again." : "The form could not send.");
    } catch {
      setError("The form could not send. Check your connection.");
    }
    setStatus("failed");
  }

  return (
    <form ref={form} class="inquiry" onSubmit={submit}>
      <fieldset>
        <legend class="mono">What are we celebrating?</legend>
        <div class="chips">
          {OCCASIONS.map((o) => (
            <button type="button" class="chip" aria-pressed={b.occasion === o} onClick={() => setBooking({ occasion: o })}>{OCCASION_LABELS[o]}</button>
          ))}
        </div>
        <p class="selection" aria-live="polite">{summary(b)}{b.addons.length > 0 && <button type="button" class="link" onClick={() => setBooking({ addons: [] })}> Remove extra</button>}</p>
      </fieldset>
      <div class="fields">
        <label>When is it?<input type="date" name="date" required min={new Date().toISOString().slice(0, 10)} /></label>
        <label>Where’s it happening?<input name="venue" required maxLength={120} autoComplete="address-level2" placeholder="e.g. Quezon City" /></label>
        <label>Your name<input name="name" required minLength={2} maxLength={80} autoComplete="name" /></label>
        <label>How can we reach you? (email, mobile or Facebook)<input name="contact" required minLength={6} maxLength={120} /></label>
        <label class="wide">Anything you’d like us to know? (optional)<textarea name="note" rows={4} maxLength={1000} placeholder="Your story, your ideas, anything goes" /></label>
        <label class="hp" aria-hidden="true">Company<input name="company" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {turnstileKey && <div class="cf-turnstile" data-sitekey={turnstileKey} data-theme="dark" />}
      <p class="note">We’ll only use these to reply to you, in line with the Data Privacy Act of 2012 (RA 10173). <a href={url("/privacy/")}>Privacy</a></p>
      <div class="cta-row">
        <button class="btn btn-brass" disabled={status === "sending" || status === "sent"}>{status === "sending" ? "Sending…" : status === "sent" ? "Sent ✓" : "Check my date →"}</button>
        <button type="button" class="btn btn-glass" onClick={messenger}>Message us (we’ll copy your details)</button>
        <button type="button" class="btn btn-glass" onClick={whatsapp}>Send on WhatsApp ↗</button>
      </div>
      <div role="status">
        {status === "sent" && <p class="toast ok">Got it! We’ll get back to you soon.</p>}
        {status === "failed" && <p class="toast bad">{error} Your message was not sent. Use Messenger or WhatsApp above and your details come with you.</p>}
        {toast && <p class="toast">{toast}</p>}
      </div>
    </form>
  );
}
