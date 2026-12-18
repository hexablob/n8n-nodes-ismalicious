import type { IDataObject } from "n8n-workflow";

/** What the node reports of a refused request, in the API's own words. */
export interface ApiRefusal {
  /** The body's `message` (or `error`): which limit refused, and why. */
  message: string;
  /** When the limit resets and the next step's link, when the body has them. */
  description?: string;
  /** Fields a workflow or an AI agent can branch on (Continue On Fail). */
  details: IDataObject;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The JSON body of a failed request, wherever n8n left it: on the
 * `NodeApiError` that `httpRequestWithAuthentication` throws
 * (`context.data`), or on the raw HTTP error (axios `response.data`, request
 * `response.body` or `error`).
 */
export function apiErrorBody(error: unknown): Record<string, unknown> | null {
  if (!isObject(error)) return null;
  const response = isObject(error.response) ? error.response : undefined;
  const cause = isObject(error.cause) ? error.cause : undefined;
  const causeResponse =
    cause && isObject(cause.response) ? cause.response : undefined;
  const candidates = [
    isObject(error.context) ? error.context.data : undefined,
    response?.data,
    response?.body,
    causeResponse?.data,
    error.error,
  ];
  for (const candidate of candidates) {
    if (isObject(candidate)) return candidate;
  }
  return null;
}

/**
 * The API's refusal, read from its body. A 429 says which limit refused
 * (the burst, the month, the scans), when it resets (`resetsAt`: the 1st at
 * 00:00 UTC for a monthly quota) and the next step (`cta`: another plan, a
 * quote, or settling a payment on hold). n8n replaces the message of every
 * 429 with "The service is receiving too many requests from you", which says
 * none of that — and which is all a Continue On Fail item used to carry.
 *
 * Same rule as `refusal_message` in the Cortex, MISP, IntelOwl and OpenCTI
 * integrations: the body's `message`, else its `error`, plus the `cta` link.
 */
export function describeApiRefusal(
  body: Record<string, unknown> | null,
): ApiRefusal | null {
  if (!body) return null;
  const message =
    typeof body.message === "string" && body.message
      ? body.message
      : typeof body.error === "string" && body.error
        ? body.error
        : null;
  if (!message) return null;

  const resetsAt =
    typeof body.resetsAt === "string" && body.resetsAt
      ? body.resetsAt
      : undefined;
  const cta = isObject(body.cta) ? body.cta : undefined;
  const url = typeof cta?.url === "string" && cta.url ? cta.url : undefined;
  const parts = [
    resetsAt ? `Resets at ${resetsAt}.` : null,
    url && !message.includes(url) ? url : null,
  ].filter((part): part is string => part !== null);

  const details: IDataObject = {};
  if (typeof body.error === "string") details.apiError = body.error;
  if (resetsAt) details.resetsAt = resetsAt;
  if (typeof body.retryAfter === "number") details.retryAfter = body.retryAfter;
  if (cta) details.cta = cta as IDataObject;
  if (typeof body.docs === "string") details.docs = body.docs;

  return {
    message,
    description: parts.length > 0 ? parts.join(" ") : undefined,
    details,
  };
}
