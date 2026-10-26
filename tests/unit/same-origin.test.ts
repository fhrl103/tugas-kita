import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "@/lib/same-origin";

function headers(values: Record<string, string>): Headers {
  return new Headers(Object.entries(values));
}

describe("pemeriksaan asal request unggahan", () => {
  it("menerima request dari origin yang sama", () => {
    expect(
      isSameOriginRequest(
        headers({
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "sec-fetch-site": "same-origin",
        }),
      ),
    ).toBe(true);
  });

  it("memakai x-forwarded-host di belakang proxy", () => {
    expect(
      isSameOriginRequest(
        headers({
          origin: "https://tugaskita.example",
          host: "internal.local",
          "x-forwarded-host": "tugaskita.example",
        }),
      ),
    ).toBe(true);
  });

  it("menolak lintas asal", () => {
    expect(
      isSameOriginRequest(
        headers({
          origin: "https://penyerang.example",
          host: "localhost:3000",
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        headers({
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "sec-fetch-site": "cross-site",
        }),
      ),
    ).toBe(false);
  });

  it("menolak origin yang tidak bisa diurai atau host kosong", () => {
    expect(isSameOriginRequest(headers({ origin: "bukan-url", host: "x" }))).toBe(
      false,
    );
    expect(
      isSameOriginRequest(headers({ origin: "http://localhost:3000" })),
    ).toBe(false);
  });

  it("menerima request tanpa origin selama bukan lintas-asal", () => {
    expect(isSameOriginRequest(headers({ host: "localhost:3000" }))).toBe(true);
  });
});
