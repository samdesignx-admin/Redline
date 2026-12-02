// Server-only adapter. RPCs must be installed and verified before enabling beta.
// Account identity comes exclusively from the existing signed session.
import { readSession } from "./_lib.js";

export function betaIdentity(token) {
  const session = typeof token === "string" ? readSession(token) : null;
  return session?.accountId || null;
}

export function validReservationId(id) {
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

export async function reserveBetaAudit(db, accountId, reservationId) {
  if (!accountId || !validReservationId(reservationId)) {
    return { ok: false, status: 400, code: "INVALID_RESERVATION" };
  }
  const { data, error } = await db.rpc("reserve_beta_audit", {
    p_account_id: accountId, p_reservation_id: reservationId
  });
  if (error || !data || typeof data !== "object") {
    return { ok: false, status: 503, code: "BETA_RESERVATION_NOT_READY" };
  }
  if (data.status === "reserved") return { ok: true, reservationId };
  if (data.status === "quota_exhausted") return { ok: false, status: 429, code: "BETA_QUOTA_EXHAUSTED" };
  return { ok: false, status: 409, code: "BETA_RESERVATION_UNAVAILABLE" };
}
