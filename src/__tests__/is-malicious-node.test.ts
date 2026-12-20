/** Tests for the isMalicious node and its credential, against n8n-workflow's real error classes */
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  NodeApiError,
  NodeConnectionTypes,
  NodeOperationError,
} from "n8n-workflow";
import type { IExecuteFunctions, INode } from "n8n-workflow";
import { describe, expect, it, vi } from "vitest";

import { IsMaliciousApi } from "../../credentials/IsMaliciousApi.credentials";
import { IsMalicious } from "../../nodes/IsMalicious/IsMalicious.node";
import { USER_AGENT } from "../check-request";

const NODE: INode = {
  id: "node-1",
  name: "isMalicious",
  type: "n8n-nodes-ismalicious.isMalicious",
  typeVersion: 1,
  position: [0, 0],
  parameters: {},
};

function context(options: {
  indicators: string[];
  apiUrl?: string;
  continueOnFail?: boolean;
  request?: (...args: unknown[]) => Promise<unknown>;
}) {
  const httpRequestWithAuthentication = vi.fn(
    options.request ?? (async () => ({ malicious: false })),
  );
  const ctx = {
    getInputData: () => options.indicators.map(() => ({ json: {} })),
    getCredentials: async () => ({
      apiKey: "base64-credential",
      apiUrl: options.apiUrl ?? "https://api.ismalicious.com",
    }),
    getNodeParameter: (_name: string, index: number) =>
      options.indicators[index],
    getNode: () => NODE,
    continueOnFail: () => options.continueOnFail ?? false,
    helpers: { httpRequestWithAuthentication },
  };
  return {
    ctx: ctx as unknown as IExecuteFunctions,
    httpRequestWithAuthentication,
  };
}

describe("IsMalicious node", () => {
  it("offers Check as the default action in the n8n node picker", () => {
    const operation = new IsMalicious().description.properties.find(
      (property) => property.name === "operation",
    );
    expect(operation).toMatchObject({
      type: "options",
      default: "check",
      options: [{ value: "check", action: "Check an indicator" }],
    });
  });

  it("sends GET /check through the credential, one paired item per input", async () => {
    const { ctx, httpRequestWithAuthentication } = context({
      indicators: ["8.8.8.8", " evil.example "],
      apiUrl: "https://api.example.test/",
    });

    const [output] = await new IsMalicious().execute.call(ctx);

    expect(output).toEqual([
      { json: { malicious: false }, pairedItem: { item: 0 } },
      { json: { malicious: false }, pairedItem: { item: 1 } },
    ]);
    expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(2);
    const [credentialName, options] =
      httpRequestWithAuthentication.mock.calls[1];
    expect(credentialName).toBe("isMaliciousApi");
    expect(options).toEqual({
      method: "GET",
      url: "https://api.example.test/check",
      qs: { query: "evil.example", enrichment: "standard" },
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      json: true,
    });
  });

  it("rejects an empty indicator as a NodeOperationError without calling the API", async () => {
    const { ctx, httpRequestWithAuthentication } = context({
      indicators: ["  "],
    });

    const error = await new IsMalicious().execute
      .call(ctx)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NodeOperationError);
    expect((error as NodeOperationError).context.itemIndex).toBe(0);
    expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
  });

  it("wraps a failed request in a NodeApiError", async () => {
    const { ctx } = context({
      indicators: ["8.8.8.8"],
      request: async () => {
        throw Object.assign(new Error("Request failed with status code 401"), {
          httpCode: "401",
        });
      },
    });

    const error = await new IsMalicious().execute
      .call(ctx)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NodeApiError);
    expect((error as NodeApiError).httpCode).toBe("401");
  });

  // The monthly 429 of a Free key, as Rust sends it (auth::upgrade).
  const MONTHLY_429 = {
    error: "Monthly quota exceeded",
    message:
      "The 50 requests of the Free plan are used for this month. They reset on 2026-11-01 at 00:00 UTC.",
    resetsAt: "2026-11-01T00:00:00Z",
    retryAfter: 2_419_200,
    docs: "https://ismalicious.com/api-docs/rate-limits",
    cta: {
      primary: "upgrade",
      url: "https://ismalicious.com/subscribe/basic-monthly?promo=QUOTA10&trigger=rate_limit&feature=monthly_quota",
    },
  };

  it("relays the API's 429 message, not n8n's generic one, from httpRequestWithAuthentication's NodeApiError", async () => {
    // n8n-core wraps a failed authenticated request in a NodeApiError whose
    // 429 message is "The service is receiving too many requests from you".
    const thrown = new NodeApiError(
      NODE,
      {
        message: "Request failed with status code 429",
        response: { status: 429, data: MONTHLY_429 },
      },
      { httpCode: "429" },
    );
    expect(thrown.message).toBe(
      "The service is receiving too many requests from you",
    );
    const { ctx } = context({
      indicators: ["8.8.8.8"],
      continueOnFail: true,
      request: async () => {
        throw thrown;
      },
    });

    const [output] = await new IsMalicious().execute.call(ctx);

    expect(output).toEqual([
      {
        json: {
          error: MONTHLY_429.message,
          httpCode: "429",
          description: `Resets at ${MONTHLY_429.resetsAt}. ${MONTHLY_429.cta.url}`,
          apiError: MONTHLY_429.error,
          resetsAt: MONTHLY_429.resetsAt,
          retryAfter: MONTHLY_429.retryAfter,
          cta: MONTHLY_429.cta,
          docs: MONTHLY_429.docs,
        },
        pairedItem: { item: 0 },
      },
    ]);
  });

  it("throws the API's 429 message when Continue On Fail is off", async () => {
    const { ctx } = context({
      indicators: ["8.8.8.8"],
      request: async () => {
        throw Object.assign(new Error("Request failed with status code 429"), {
          httpCode: "429",
          response: { status: 429, data: MONTHLY_429 },
        });
      },
    });

    const error = (await new IsMalicious().execute
      .call(ctx)
      .catch((e: unknown) => e)) as NodeApiError;

    expect(error).toBeInstanceOf(NodeApiError);
    expect(error.httpCode).toBe("429");
    expect(error.message).toBe(MONTHLY_429.message);
    expect(error.description).toContain(MONTHLY_429.resetsAt);
    expect(error.description).toContain(MONTHLY_429.cta.url);
  });

  it("tells a burst from a used-up month", async () => {
    const burst = {
      error: "Rate limit exceeded",
      message:
        "Rate limit exceeded: 60 requests per minute. Retry in 30 seconds.",
      retryAfter: 30,
    };
    const { ctx } = context({
      indicators: ["8.8.8.8"],
      continueOnFail: true,
      request: async () => {
        throw new NodeApiError(
          NODE,
          {
            message: "Request failed with status code 429",
            response: { status: 429, data: burst },
          },
          { httpCode: "429" },
        );
      },
    });

    const [[item]] = await new IsMalicious().execute.call(ctx);

    expect(item.json.error).toBe(burst.message);
    expect(item.json.retryAfter).toBe(30);
    expect(item.json).not.toHaveProperty("resetsAt");
    expect(item.json).not.toHaveProperty("description");
  });

  it("turns a failure into an error item when Continue On Fail is on", async () => {
    const { ctx } = context({
      indicators: ["", "8.8.8.8"],
      continueOnFail: true,
    });

    const [output] = await new IsMalicious().execute.call(ctx);

    expect(output).toEqual([
      { json: { error: "The indicator is empty" }, pairedItem: { item: 0 } },
      { json: { malicious: false }, pairedItem: { item: 1 } },
    ]);
  });

  it("declares what community-node verification requires", () => {
    const { description } = new IsMalicious();

    expect(description.usableAsTool).toBe(true);
    expect(description.subtitle).toBeTruthy();
    expect(description.inputs).toEqual([NodeConnectionTypes.Main]);
    expect(description.outputs).toEqual([NodeConnectionTypes.Main]);
    expect(description.credentials).toEqual([
      { name: new IsMaliciousApi().name, required: true },
    ]);
  });
});

describe("IsMaliciousApi credential", () => {
  const credential = new IsMaliciousApi();

  it("sends the key as X-API-KEY", () => {
    expect(credential.authenticate).toEqual({
      type: "generic",
      properties: { headers: { "X-API-KEY": "={{$credentials.apiKey}}" } },
    });
  });

  it("tests against GET /gate/quota, which is authenticated and unmetered", () => {
    expect(credential.test?.request).toMatchObject({
      url: "/gate/quota",
      method: "GET",
    });
    expect(credential.test?.request.baseURL).toContain("$credentials.apiUrl");
  });

  it("points its icon at the node's SVG", () => {
    const root = join(__dirname, "..", "..", "credentials");
    const icon = credential.icon as { light: string; dark: string };
    for (const path of [icon.light, icon.dark]) {
      expect(existsSync(join(root, path.replace(/^file:/, "")))).toBe(true);
    }
  });
});
