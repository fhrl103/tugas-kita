import { describe, expect, it } from "vitest";
import {
  addDaysIso,
  daysBetweenIso,
  isIsoCalendarDate,
  jakartaDate,
} from "@/lib/dates";

describe("jakartaDate", () => {
  it("memakai tanggal Jakarta, bukan UTC, tepat di batas hari", () => {
    // 23:59:59 WIB (UTC+7) masih tanggal 27.
    expect(jakartaDate(new Date("2026-10-27T16:59:59.000Z"))).toBe("2026-10-27");
    // 00:00:00 WIB sudah tanggal 28.
    expect(jakartaDate(new Date("2026-10-27T17:00:00.000Z"))).toBe("2026-10-28");
  });

  it("menggeser tanggal saat tengah malam WIB melewati batas bulan", () => {
    expect(jakartaDate(new Date("2026-01-31T16:59:59.000Z"))).toBe("2026-01-31");
    expect(jakartaDate(new Date("2026-01-31T17:00:00.000Z"))).toBe("2026-02-01");
  });

  it("tidak terpengaruh zona waktu proses server", () => {
    // 2026-03-01 06:30 WIB = 2026-02-28 23:30 UTC.
    expect(jakartaDate(new Date("2026-02-28T23:30:00.000Z"))).toBe("2026-03-01");
  });
});

describe("addDaysIso", () => {
  it("melewati batas bulan dan tahun", () => {
    expect(addDaysIso("2026-10-27", 5)).toBe("2026-11-01");
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("menangani tahun kabisat", () => {
    expect(addDaysIso("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDaysIso("2024-02-28", 2)).toBe("2024-03-01");
    expect(addDaysIso("2026-02-28", 1)).toBe("2026-03-01");
  });
});

describe("daysBetweenIso", () => {
  it("menghitung selisih hari kalender", () => {
    expect(daysBetweenIso("2026-10-27", "2026-10-27")).toBe(0);
    expect(daysBetweenIso("2026-10-27", "2026-10-28")).toBe(1);
    expect(daysBetweenIso("2026-10-27", "2026-10-26")).toBe(-1);
    expect(daysBetweenIso("2026-10-27", "2026-11-27")).toBe(31);
    expect(daysBetweenIso("2026-12-31", "2027-01-01")).toBe(1);
  });

  it("mengembalikan NaN untuk tanggal tidak valid", () => {
    expect(daysBetweenIso("2026-10-27", "bukan-tanggal")).toBeNaN();
    expect(daysBetweenIso("2026-10-27", "2026-02-30")).toBeNaN();
  });
});

describe("isIsoCalendarDate", () => {
  it("menerima tanggal ISO yang benar", () => {
    expect(isIsoCalendarDate("2026-10-27")).toBe(true);
    expect(isIsoCalendarDate("2024-02-29")).toBe(true);
  });

  it("menolak tanggal yang tidak ada atau formatnya tidak ISO", () => {
    expect(isIsoCalendarDate("2026-02-30")).toBe(false);
    expect(isIsoCalendarDate("2026-13-01")).toBe(false);
    expect(isIsoCalendarDate("2026-1-1")).toBe(false);
    expect(isIsoCalendarDate("")).toBe(false);
    expect(isIsoCalendarDate("27-10-2026")).toBe(false);
  });
});
