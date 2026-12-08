import React, { useEffect, useState } from "react";

const COLORS = {
  ink: "#173B33", muted: "#557269", green: "#13765E",
  border: "#D8E8E1", tint: "#F1FAF6", white: "#FFFFFF",
};
const cardStyle = {
  background: COLORS.white, border: "1px solid " + COLORS.border,
  borderRadius: 16, padding: 18, marginBottom: 14,
};
const fieldStyle = {
  width: "100%", border: "1px solid #BBD3C9", background: "#fff",
  borderRadius: 10, padding: "12px 13px", color: COLORS.ink,
  fontSize: 14, fontFamily: "inherit",
};
const buttonStyle = {
  border: "none", borderRadius: 10, padding: "11px 16px",
  background: "#0F8069", color: "#fff", fontSize: 13,
  fontWeight: 750, cursor: "pointer",
};
export default function HelpPage({ getToken, user, onLogin, onClose }) {
  const [supportEmail, setSupportEmail] = useState(user?.email || "");
  const [supportMessage, setSupportMessage] = useState("");
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportResult, setSupportResult] = useState("");
  const [supportError, setSupportError] = useState("");

  useEffect(() => { if (user?.email) setSupportEmail(user.email); }, [user?.email]);

  async function submitSupport(event) {
    event.preventDefault();
    if (supportLoading || supportMessage.trim().length < 5) return;
    setSupportLoading(true);
    setSupportResult("");
    setSupportError("");
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: supportEmail.trim(),
          message: supportMessage.trim(),
          page: "help-center",
          transcript: [],
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to send your message.");
      setSupportResult("Message sent" + (result.ref ? " · Reference " + result.ref : "") + ". We'll reply by email.");
      setSupportMessage("");
    } catch (error) {
      setSupportError(error.message || "Unable to contact support.");
    } finally {
      setSupportLoading(false);
    }
  }

  return (
    <section aria-label="Help and support" style={{ maxWidth: 720, margin: "0 auto 28px", color: COLORS.ink }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, marginBottom: 18 }}>
        <div>
          <div style={{ color: COLORS.green, letterSpacing: 2, fontSize: 10, fontWeight: 800 }}>UXNEST SUPPORT</div>
          <h1 style={{ fontSize: "clamp(23px, 5vw, 28px)", fontWeight: 850, margin: "6px 0 0" }}>Help & Support</h1>
        </div>
        <button type="button" onClick={onClose} style={{ border: "1px solid " + COLORS.border, background: "#fff", borderRadius: 10, padding: "9px 13px", cursor: "pointer", color: COLORS.ink }}>Back</button>
      </header>

      <div style={{ ...cardStyle, background: COLORS.tint }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, margin: "0 0 8px" }}>How can we help?</h2>
        <p style={{ color: COLORS.muted, lineHeight: 1.65, fontSize: 13, margin: 0 }}>
          Get assistance with audit results, account access, audit credits or other questions.
          You can also use the support chat in the bottom-right corner.
        </p>
        <p style={{ margin: "12px 0 0", fontSize: 13, fontWeight: 750, lineHeight: 1.6 }}>
          <a href="mailto:support@uxnest.ai?subject=UXNest%20Support" style={{ color: COLORS.green, overflowWrap: "anywhere", textDecoration: "underline", textUnderlineOffset: 3 }}>support@uxnest.ai</a>
        </p>
      </div>

      <div style={cardStyle}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16 }}>Frequently asked questions</h2>
        <details style={{ borderBottom: "1px solid " + COLORS.border, padding: "9px 0" }}>
          <summary style={{ cursor: "pointer", fontWeight: 650, fontSize: 14 }}>Why couldn't UXNest audit my website?</summary>
          <p style={{ color: COLORS.muted, lineHeight: 1.6, fontSize: 13 }}>Some websites block automated access. Try another publicly accessible page instead. An inaccessible website does not automatically mean it has a UX problem.</p>
        </details>
        <details style={{ borderBottom: "1px solid " + COLORS.border, padding: "9px 0" }}>
          <summary style={{ cursor: "pointer", fontWeight: 650, fontSize: 14 }}>How many free audits do I get?</summary>
          <p style={{ color: COLORS.muted, lineHeight: 1.6, fontSize: 13 }}>Each account receives three free completed audits per calendar month (UTC). Contact support if your balance looks incorrect.</p>
        </details>
        <details style={{ padding: "9px 0" }}>
          <summary style={{ cursor: "pointer", fontWeight: 650, fontSize: 14 }}>Can I access or delete my account data?</summary>
          <p style={{ color: COLORS.muted, lineHeight: 1.6, fontSize: 13 }}>You can request access or deletion using the contact form below. We may verify account ownership. See our <a href="/#legal-privacy" style={{ color: COLORS.green }}>Privacy Policy</a>.</p>
        </details>
      </div>

      <div style={cardStyle}>
        <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>Contact the UXNest team</h2>
        <p style={{ color: COLORS.muted, fontSize: 13, lineHeight: 1.6 }}>Describe the issue and we'll follow up by email. Please don't include passwords or payment card details.</p>
        <form onSubmit={submitSupport} style={{ display: "grid", gap: 12 }}>
          <label style={{ display: "grid", gap: 5, fontSize: 13, fontWeight: 650 }}>
            Email address
            <input type="email" required autoComplete="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} style={fieldStyle} />
          </label>
          <label style={{ display: "grid", gap: 5, fontSize: 13, fontWeight: 650 }}>
            What can we help you with?
            <textarea value={supportMessage} required minLength={5} maxLength={3000} rows={4} onChange={(e) => setSupportMessage(e.target.value)} style={{ ...fieldStyle, resize: "vertical" }} placeholder="Tell us what happened…" />
          </label>
          <div><button type="submit" disabled={supportLoading || supportMessage.trim().length < 5} style={{ ...buttonStyle, opacity: supportLoading ? 0.6 : 1 }}>{supportLoading ? "Sending…" : "Send message"}</button></div>
          {supportResult && <p role="status" style={{ color: COLORS.green, margin: 0, fontSize: 13 }}>{supportResult}</p>}
          {supportError && <p role="alert" style={{ color: "#A42632", margin: 0, fontSize: 13 }}>{supportError}</p>}
        </form>
      </div>

    </section>
  );
}
