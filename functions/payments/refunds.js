// Refund rules (owner policy). Nothing is refunded automatically: every request is
// reviewed by the owner. These functions only say whether a request may be made,
// and how much is left to refund.
//
//  - One Day: ask within 24 hours AND before expiry.
//  - One Week / Month / Year: ask within 48 hours, unused.
//  - One Match: ask before broadcast usage (and within 48 hours).
//  - Duplicate payment, or paid-but-not-activated: always a full refund claim.
//  - Technical problems: reviewed one by one.
// "Usage" = the first time live match data was delivered to the production
// overlay (usedAtMs). A preview, choosing a match or copying a link is not usage.

const HOUR_MS = 60 * 60 * 1000;
const REASONS = ['DUPLICATE_PAYMENT', 'ACTIVATION_FAILED', 'TECHNICAL_ISSUE', 'WRONG_PLAN', 'CHANGE_OF_MIND', 'FEATURE_NOT_WORKING', 'OTHER'];

function refundEligibility({ purchase, reason, nowMs, usedAtMs }) {
  const { planId, purchasedAtMs, expiresAtMs, capturedPaise, refundedPaise = 0, pendingRefundPaise = 0 } = purchase;
  if (!REASONS.includes(reason)) return { eligible: false, code: 'BAD_REASON' };
  if (!capturedPaise || capturedPaise <= 0) return { eligible: false, code: 'NOT_CAPTURED' };
  const refundable = capturedPaise - refundedPaise - pendingRefundPaise;
  if (refundable <= 0) return { eligible: false, code: 'NOTHING_REFUNDABLE' };

  if (reason === 'DUPLICATE_PAYMENT' || reason === 'ACTIVATION_FAILED') return { eligible: true, code: 'FULL_CLAIM', refundablePaise: refundable };
  if (reason === 'TECHNICAL_ISSUE' || reason === 'FEATURE_NOT_WORKING') return { eligible: true, code: 'INDIVIDUAL_REVIEW', refundablePaise: refundable };

  // Ordinary reasons (wrong plan, change of mind, other): unused plan within the window.
  const used = usedAtMs != null && usedAtMs <= nowMs;
  const age = nowMs - purchasedAtMs;
  if (planId === 'ONE_DAY') {
    if (age > 24 * HOUR_MS) return { eligible: false, code: 'WINDOW_CLOSED' };
    if (expiresAtMs && nowMs >= expiresAtMs) return { eligible: false, code: 'EXPIRED' };
  } else if (age > 48 * HOUR_MS) {
    return { eligible: false, code: 'WINDOW_CLOSED' };
  }
  if (used) return { eligible: false, code: 'ALREADY_USED' };
  return { eligible: true, code: 'UNUSED_WINDOW', refundablePaise: refundable };
}

/** An owner-approved amount may not exceed what was captured less earlier and pending refunds. */
function approvedAmountOk({ capturedPaise, refundedPaise = 0, pendingRefundPaise = 0, amountPaise }) {
  return Number.isInteger(amountPaise) && amountPaise > 0 && amountPaise <= capturedPaise - refundedPaise - pendingRefundPaise;
}

/** Public status shown to the user. Never claims money reached the bank before the provider confirms. */
const REFUND_STATUS = ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PROCESSING', 'PROCESSED', 'FAILED'];

/** Full processed refund revokes that purchase's entitlement. Partial, pending, rejected or failed ones do not. */
function shouldRevoke({ capturedPaise, totalProcessedPaise, status }) {
  return status === 'PROCESSED' && totalProcessedPaise >= capturedPaise;
}

module.exports = { HOUR_MS, REASONS, REFUND_STATUS, refundEligibility, approvedAmountOk, shouldRevoke };
