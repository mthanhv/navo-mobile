/// <reference types="jest" />
import { wordParams } from "./errors";

describe("wordParams", () => {
  it("shows an amount sent with its currency as money (staging report: '135803' → '135.803 VND')", () => {
    expect(wordParams({ left: "135803", currency: "VND" })).toEqual({ left: "135.803 VND", currency: "VND" });
  });
  it("leaves params without a currency, and non-decimal values, as they are", () => {
    expect(wordParams({ left: "135803" })).toEqual({ left: "135803" });
    expect(wordParams({ max_scale: 0, currency: "VND" })).toEqual({ max_scale: 0, currency: "VND" });
    expect(wordParams(undefined)).toEqual({});
  });
});
