/** Tests for reading the API's refusal out of an n8n request error */
import { describe, expect, it } from "vitest";

import { apiErrorBody, describeApiRefusal } from "../api-refusal";

describe("apiErrorBody", () => {
  const body = { error: "Rate limit exceeded" };

  it("finds the body wherever n8n left it", () => {
    expect(apiErrorBody({ context: { data: body } })).toBe(body);
    expect(apiErrorBody({ response: { data: body } })).toBe(body);
    expect(apiErrorBody({ response: { body } })).toBe(body);
    expect(apiErrorBody({ cause: { response: { data: body } } })).toBe(body);
    expect(apiErrorBody({ error: body })).toBe(body);
  });

  it("returns null for anything else", () => {
    expect(apiErrorBody(new Error("socket hang up"))).toBeNull();
    expect(apiErrorBody({ response: { data: "<html>" } })).toBeNull();
    expect(apiErrorBody(null)).toBeNull();
  });
});

describe("describeApiRefusal", () => {
  it("prefers the message, then the error", () => {
    expect(describeApiRefusal({ error: "Invalid API key" })?.message).toBe(
      "Invalid API key",
    );
    expect(
      describeApiRefusal({ error: "Rate limit exceeded", message: "Wait." })
        ?.message,
    ).toBe("Wait.");
  });

  it("does not repeat a link the message already gives", () => {
    const url = "https://ismalicious.com/resources/contact?usage=enterprise";
    expect(
      describeApiRefusal({ message: `Request a quote: ${url}`, cta: { url } })
        ?.description,
    ).toBeUndefined();
  });

  it("has nothing to say without a message", () => {
    expect(describeApiRefusal(null)).toBeNull();
    expect(describeApiRefusal({ status: 429 })).toBeNull();
  });
});
