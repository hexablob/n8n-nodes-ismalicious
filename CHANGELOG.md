# Changelog

## 0.1.5

No change of behaviour: one source comment is reworded. The node sends
`n8n-nodes-ismalicious/0.1.5` as its User-Agent.

## 0.1.4

The n8n action picker now shows **Check an indicator**. Check is the default
operation, so existing workflows and saved credentials keep working without
changes. The node sends `n8n-nodes-ismalicious/0.1.4` as its User-Agent.

## 0.1.3

The credential field says what it takes.

- The field was labelled **API Key** and took the `X-API-KEY` value, the
  Base64 of `apiKey:apiSecret`: given the raw key, every call was refused with
  401. It is now labelled **X-API-KEY Value**, and its description points to
  the account page, which shows that value ready to copy. Its internal name is
  still `apiKey`: saved credentials keep working.

## 0.1.2

A refused request now says what the API said.

- n8n replaces the message of every 429 with "The service is receiving too
  many requests from you", and a Continue On Fail item carried only that: no
  word of which limit refused, when it resets or what to do next. The error's
  message is now the response's `message` (else its `error`), and its
  description gives the reset date (`resetsAt`, the 1st at 00:00 UTC for a
  monthly quota) and the offer's link (`cta.url`). Same rule as the Cortex,
  MISP, IntelOwl and OpenCTI integrations.
- A Continue On Fail error item also carries `httpCode` and `description`,
  plus `resetsAt`, `retryAfter`, `cta`, `docs` and `apiError` when the
  response has them, so a workflow or an AI Agent can tell a used-up month
  from a one-minute burst.
- `User-Agent: n8n-nodes-ismalicious/0.1.2`.

## 0.1.1

Brings the package in line with n8n's community-node verification rules.
`@n8n/scan-community-package` failed 0.1.0 with 12 errors; 0.1.1 has none.

- The credential sends the key itself: an `authenticate` block adds the
  `X-API-KEY` header, and the node calls `httpRequestWithAuthentication`
  instead of reading the key and setting the header by hand.
- The credential has a test. **Test** in the credential dialog calls
  `GET /gate/quota`, which rejects a bad key with 401 and does not use up any
  of the monthly request quota.
- Errors are `NodeApiError`s (request failures, which keep their HTTP status)
  or `NodeOperationError`s (an empty indicator, now caught before any request
  is sent). In 0.1.0 the node re-threw the raw error.
- The node can be used as a tool by an AI Agent (`usableAsTool`). It also has
  a subtitle, and its inputs and outputs use `NodeConnectionTypes.Main`.
- The node and the credential declare their icon in `{ light, dark }` form.
  Both variants point to the same file, which renders on either theme.
- Requests carry `User-Agent: n8n-nodes-ismalicious/<version>`, so the API
  can attribute them to this node.
- `package.json`: `n8n-workflow` is a peer dependency (`*`), `author` has a
  name and an email, and `repository` points to the public repository that
  publishes the package.

## 0.1.0

First release: one **Check** operation that looks up an IP address, domain, or
URL with `GET /check`.
