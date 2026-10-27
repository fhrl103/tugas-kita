import { describe, expect, it } from "vitest";
import {
  computeAdminStats,
  deadlineMarker,
  filterRushOrders,
  isOpenOrder,
  isRevenueOrder,
  orderCreatedDate,
  parseOrderSort,
  parseStatsPeriod,
  rushOrderCount,
  sortOrders,
  statsPeriodRange,
} from "@/lib/admin-insights";
import { jakartaDate } from "@/lib/dates";
import type { Order, OrderPricing, OrderStatus, StatusEvent } from "@/lib/types";

// 27 Okt 2026, 10:00 WIB.
const NOW = new Date("2026-10-27T03:00:00.000Z");
const TODAY = jakartaDate(NOW);

function makePricing(overrides: Partial<OrderPricing> = {}): OrderPricing {
  const base_price = overrides.base_price ?? 30000;
  const page_surcharge = overrides.page_surcharge ?? 0;
  const rush_surcharge = overrides.rush_surcharge ?? 0;
  return {
    base_price,
    page_surcharge,
    rush_surcharge,
    pages: overrides.pages ?? 12,
    rush: overrides.rush ?? false,
    total: overrides.total ?? base_price + page_surcharge + rush_surcharge,
  };
}

function makeOrder(overrides: Partial<Order> = {}): Order {
  const created_at = overrides.created_at ?? "2026-10-20T03:00:00.000Z";
  const history: StatusEvent[] = overrides.history ?? [
    { status: "baru", at: created_at },
  ];

  return {
    id: "order-1",
    tracking_code: "TK-ABCDEF",
    created_at,
    package_id: "standar",
    title: "Judul pesanan",
    deadline: "2026-11-10",
    client_name: "Client",
    client_contact: "081234567890",
    instructions: "",
    sources: "",
    length: "",
    notes: "",
    price: 30000,
    pricing: makePricing(),
    status: "baru",
    revisions_quota: 1,
    revisions_used: 0,
    payment_confirmed_at: null,
    half_sent_at: null,
    history,
    attachments: [],
    ...overrides,
  };
}

describe("deadlineMarker", () => {
  it("menandai tenggat hari ini, besok, dan dua hari lagi", () => {
    expect(deadlineMarker(makeOrder({ deadline: TODAY }), TODAY)).toEqual({
      tone: "hari_ini",
      label: "Jatuh tempo hari ini",
      days: 0,
    });
    expect(deadlineMarker(makeOrder({ deadline: "2026-10-28" }), TODAY)).toEqual(
      {
        tone: "besok",
        label: "Jatuh tempo besok",
        days: 1,
      },
    );
    expect(deadlineMarker(makeOrder({ deadline: "2026-10-29" }), TODAY)).toEqual(
      {
        tone: "dua_hari",
        label: "Sisa 2 hari",
        days: 2,
      },
    );
  });

  it("tidak menandai tenggat yang masih lebih dari dua hari", () => {
    expect(deadlineMarker(makeOrder({ deadline: "2026-10-30" }), TODAY)).toBeNull();
    expect(deadlineMarker(makeOrder({ deadline: "2026-11-10" }), TODAY)).toBeNull();
  });

  it("menandai pesanan yang sudah lewat tenggat", () => {
    expect(deadlineMarker(makeOrder({ deadline: "2026-10-26" }), TODAY)).toEqual({
      tone: "terlambat",
      label: "Terlambat 1 hari",
      days: -1,
    });
    expect(deadlineMarker(makeOrder({ deadline: "2026-10-20" }), TODAY)).toEqual({
      tone: "terlambat",
      label: "Terlambat 7 hari",
      days: -7,
    });
  });

  it("tidak menandai pesanan yang sudah selesai atau dibatalkan", () => {
    for (const status of ["selesai", "dibatalkan"] as OrderStatus[]) {
      expect(
        deadlineMarker(makeOrder({ status, deadline: "2026-10-20" }), TODAY),
      ).toBeNull();
    }
  });

  it("tetap menandai pesanan yang belum selesai walau sudah dibayar", () => {
    for (const status of [
      "baru",
      "diproses",
      "setengah_jadi",
      "dibayar",
      "revisi",
    ] as OrderStatus[]) {
      expect(
        deadlineMarker(makeOrder({ status, deadline: "2026-10-29" }), TODAY),
      ).not.toBeNull();
    }
  });

  it("mengabaikan tenggat yang tidak valid", () => {
    expect(deadlineMarker(makeOrder({ deadline: "" }), TODAY)).toBeNull();
    expect(deadlineMarker(makeOrder({ deadline: "2026-02-30" }), TODAY)).toBeNull();
  });

  it("mengikuti batas hari kalender Jakarta, bukan UTC", () => {
    // 23:59:59 WIB tanggal 27 -> tenggat 28 masih "besok".
    const lateNight = new Date("2026-10-27T16:59:59.000Z");
    expect(
      deadlineMarker(makeOrder({ deadline: "2026-10-28" }), jakartaDate(lateNight)),
    ).toMatchObject({ tone: "besok" });

    // 00:00 WIB tanggal 28 -> tenggat 28 sudah "hari ini".
    const midnight = new Date("2026-10-27T17:00:00.000Z");
    expect(
      deadlineMarker(makeOrder({ deadline: "2026-10-28" }), jakartaDate(midnight)),
    ).toMatchObject({ tone: "hari_ini" });
  });
});

describe("isOpenOrder", () => {
  it("hanya selesai dan dibatalkan yang dianggap tertutup", () => {
    expect(isOpenOrder("selesai")).toBe(false);
    expect(isOpenOrder("dibatalkan")).toBe(false);
    for (const status of [
      "baru",
      "diproses",
      "setengah_jadi",
      "dibayar",
      "revisi",
    ] as OrderStatus[]) {
      expect(isOpenOrder(status)).toBe(true);
    }
  });
});

describe("sortOrders", () => {
  const overdue = makeOrder({
    id: "overdue",
    deadline: "2026-10-20",
    created_at: "2026-10-10T03:00:00.000Z",
  });
  const soon = makeOrder({
    id: "soon",
    deadline: "2026-10-28",
    created_at: "2026-10-11T03:00:00.000Z",
  });
  const later = makeOrder({
    id: "later",
    deadline: "2026-11-20",
    created_at: "2026-10-12T03:00:00.000Z",
  });
  const noDeadline = makeOrder({
    id: "no-deadline",
    deadline: "",
    created_at: "2026-10-13T03:00:00.000Z",
  });
  const done = makeOrder({
    id: "done",
    status: "selesai",
    deadline: "2026-10-19",
    created_at: "2026-10-14T03:00:00.000Z",
  });

  it("mengurutkan terbaru berdasarkan waktu dibuat", () => {
    const sorted = sortOrders([overdue, done, soon, later], "terbaru");
    expect(sorted.map((order) => order.id)).toEqual([
      "done",
      "later",
      "soon",
      "overdue",
    ]);
  });

  it("menaruh pesanan paling mendesak di atas dan yang tertutup di bawah", () => {
    const sorted = sortOrders([done, later, noDeadline, soon, overdue], "tenggat");
    expect(sorted.map((order) => order.id)).toEqual([
      "overdue",
      "soon",
      "later",
      "no-deadline",
      "done",
    ]);
  });

  it("tidak mengubah susunan array asli", () => {
    const orders = [overdue, soon, later];
    sortOrders(orders, "tenggat");
    expect(orders.map((order) => order.id)).toEqual(["overdue", "soon", "later"]);
  });
});

describe("parseOrderSort / parseStatsPeriod", () => {
  it("mengembalikan nilai default untuk input tak dikenal", () => {
    expect(parseOrderSort(undefined)).toBe("terbaru");
    expect(parseOrderSort("ngawur")).toBe("terbaru");
    expect(parseOrderSort("tenggat")).toBe("tenggat");
    expect(parseStatsPeriod(undefined)).toBe("bulan");
    expect(parseStatsPeriod("ngawur")).toBe("bulan");
    expect(parseStatsPeriod("30hari")).toBe("30hari");
    expect(parseStatsPeriod("semua")).toBe("semua");
  });
});

describe("filter kilat", () => {
  const rush = makeOrder({
    id: "rush",
    pricing: makePricing({ rush: true, rush_surcharge: 15000 }),
    price: 45000,
  });
  const normal = makeOrder({ id: "normal" });
  const legacy = makeOrder({ id: "legacy", pricing: null });

  it("hanya mengenali pesanan dengan rincian harga bertanda kilat", () => {
    expect(filterRushOrders([rush, normal, legacy]).map((order) => order.id)).toEqual([
      "rush",
    ]);
    expect(rushOrderCount([rush, normal, legacy])).toBe(1);
  });
});

describe("statsPeriodRange", () => {
  it("menghitung bulan berjalan menurut WIB", () => {
    expect(statsPeriodRange("bulan", NOW)).toEqual({
      start: "2026-10-01",
      end: "2026-10-27",
    });
  });

  it("menghitung 30 hari terakhir termasuk hari ini", () => {
    expect(statsPeriodRange("30hari", NOW)).toEqual({
      start: "2026-09-28",
      end: "2026-10-27",
    });
  });

  it("memakai WIB saat UTC masih bulan sebelumnya", () => {
    // 1 Nov 2026 00:30 WIB; UTC masih 31 Okt.
    const earlyNovember = new Date("2026-10-31T17:30:00.000Z");
    expect(statsPeriodRange("bulan", earlyNovember)).toEqual({
      start: "2026-11-01",
      end: "2026-11-01",
    });
  });

  it("periode semua tidak membatasi tanggal", () => {
    expect(statsPeriodRange("semua", NOW)).toBeNull();
  });
});

describe("computeAdminStats", () => {
  it("mengembalikan angka nol untuk data kosong", () => {
    const stats = computeAdminStats([], { period: "bulan", now: NOW });

    expect(stats.ordersInPeriod).toBe(0);
    expect(stats.revenue.total).toBe(0);
    expect(stats.revenue.orders).toBe(0);
    expect(stats.revenue.byPackage).toHaveLength(4);
    expect(stats.revenue.byPackage.every((entry) => entry.revenue === 0)).toBe(true);
    expect(stats.statusCounts).toHaveLength(7);
    expect(stats.statusCounts.every((entry) => entry.count === 0)).toBe(true);
    expect(stats.completion).toEqual({
      averageDays: null,
      samples: 0,
      skipped: 0,
    });
    expect(stats.unpaidHalf).toEqual({
      count: 0,
      totalValue: 0,
      oldestDays: null,
    });
    expect(stats.rushOrders).toBe(0);
    expect(stats.pageSurchargeOrders).toBe(0);
    expect(stats.dataQuality).toEqual({
      missingPricing: 0,
      invalidCreatedAt: 0,
    });
  });

  it("hanya menghitung pesanan yang dibuat pada periode berjalan", () => {
    const inSeptember = makeOrder({
      id: "september",
      created_at: "2026-09-15T03:00:00.000Z",
    });
    const lateSeptember = makeOrder({
      id: "akhir-september",
      created_at: "2026-09-29T03:00:00.000Z",
    });
    const october = makeOrder({
      id: "oktober",
      created_at: "2026-10-02T03:00:00.000Z",
    });
    const orders = [inSeptember, lateSeptember, october];

    expect(
      computeAdminStats(orders, { period: "bulan", now: NOW }).ordersInPeriod,
    ).toBe(1);
    expect(
      computeAdminStats(orders, { period: "30hari", now: NOW }).ordersInPeriod,
    ).toBe(2);
    expect(
      computeAdminStats(orders, { period: "semua", now: NOW }).ordersInPeriod,
    ).toBe(3);
  });

  it("memakai tanggal Jakarta saat pesanan dibuat di batas bulan", () => {
    // 1 Okt 2026 00:30 WIB (UTC masih 30 Sep).
    const justAfterMidnight = makeOrder({
      created_at: "2026-09-30T17:30:00.000Z",
    });
    // 30 Sep 2026 23:30 WIB.
    const justBeforeMidnight = makeOrder({
      id: "before",
      created_at: "2026-09-30T16:30:00.000Z",
    });

    expect(orderCreatedDate(justAfterMidnight)).toBe("2026-10-01");
    expect(orderCreatedDate(justBeforeMidnight)).toBe("2026-09-30");
    expect(
      computeAdminStats([justAfterMidnight, justBeforeMidnight], {
        period: "bulan",
        now: NOW,
      }).ordersInPeriod,
    ).toBe(1);
  });

  it("menghitung pendapatan hanya dari pesanan yang sudah dibayar atau selesai", () => {
    const paid = makeOrder({
      id: "paid",
      status: "dibayar",
      price: 45000,
      pricing: makePricing({ rush: true, rush_surcharge: 15000 }),
    });
    const finished = makeOrder({
      id: "finished",
      status: "selesai",
      package_id: "plus",
      price: 60000,
      pricing: makePricing({ base_price: 60000 }),
      history: [
        { status: "baru", at: "2026-10-20T03:00:00.000Z" },
        { status: "selesai", at: "2026-10-22T03:00:00.000Z" },
      ],
    });
    const inRevision = makeOrder({
      id: "revisi",
      status: "revisi",
      payment_confirmed_at: "2026-10-21T03:00:00.000Z",
      price: 60000,
      package_id: "plus",
      pricing: makePricing({ base_price: 60000 }),
    });
    const unpaid = makeOrder({ id: "unpaid", status: "setengah_jadi" });
    const fresh = makeOrder({ id: "fresh", status: "baru" });

    const stats = computeAdminStats([paid, finished, inRevision, unpaid, fresh], {
      period: "bulan",
      now: NOW,
    });

    expect(stats.revenue.total).toBe(45000 + 60000 + 60000);
    expect(stats.revenue.orders).toBe(3);
    expect(
      stats.revenue.byPackage.find((entry) => entry.package_id === "standar"),
    ).toMatchObject({ orders: 1, revenue: 45000 });
    expect(
      stats.revenue.byPackage.find((entry) => entry.package_id === "plus"),
    ).toMatchObject({ orders: 2, revenue: 120000 });
    expect(
      stats.revenue.byPackage.find((entry) => entry.package_id === "hemat"),
    ).toMatchObject({ orders: 0, revenue: 0 });
  });

  it("menghitung jumlah pesanan per status", () => {
    const orders = [
      makeOrder({ id: "1", status: "baru" }),
      makeOrder({ id: "2", status: "baru" }),
      makeOrder({ id: "3", status: "diproses" }),
      makeOrder({ id: "4", status: "selesai" }),
    ];
    const stats = computeAdminStats(orders, { period: "bulan", now: NOW });

    expect(
      stats.statusCounts.find((entry) => entry.status === "baru")?.count,
    ).toBe(2);
    expect(
      stats.statusCounts.find((entry) => entry.status === "diproses")?.count,
    ).toBe(1);
    expect(
      stats.statusCounts.find((entry) => entry.status === "selesai")?.count,
    ).toBe(1);
    expect(
      stats.statusCounts.find((entry) => entry.status === "dibatalkan")?.count,
    ).toBe(0);
  });

  it("menghitung rata-rata durasi dari riwayat selesai", () => {
    const twoAndHalfDays = makeOrder({
      id: "a",
      status: "selesai",
      created_at: "2026-10-20T03:00:00.000Z",
      history: [
        { status: "baru", at: "2026-10-20T03:00:00.000Z" },
        { status: "selesai", at: "2026-10-22T15:00:00.000Z" },
      ],
    });
    const fiveDays = makeOrder({
      id: "b",
      status: "selesai",
      created_at: "2026-10-20T03:00:00.000Z",
      history: [
        { status: "baru", at: "2026-10-20T03:00:00.000Z" },
        { status: "selesai", at: "2026-10-25T03:00:00.000Z" },
      ],
    });

    const stats = computeAdminStats([twoAndHalfDays, fiveDays], {
      period: "bulan",
      now: NOW,
    });

    expect(stats.completion.samples).toBe(2);
    expect(stats.completion.skipped).toBe(0);
    expect(stats.completion.averageDays).toBe(3.8);
  });

  it("melewati pesanan selesai tanpa riwayat waktu selesai", () => {
    const legacyDone = makeOrder({
      id: "legacy-done",
      status: "selesai",
      history: [{ status: "baru", at: "2026-10-20T03:00:00.000Z" }],
    });

    const stats = computeAdminStats([legacyDone], {
      period: "bulan",
      now: NOW,
    });

    expect(stats.completion.averageDays).toBeNull();
    expect(stats.completion.samples).toBe(0);
    expect(stats.completion.skipped).toBe(1);
  });

  it("menghitung pesanan tertahan di setengah jadi tanpa pembayaran", () => {
    const oldest = makeOrder({
      id: "oldest",
      status: "setengah_jadi",
      created_at: "2026-10-17T03:00:00.000Z",
      price: 45000,
      pricing: makePricing({ rush: true, rush_surcharge: 15000 }),
    });
    const newer = makeOrder({
      id: "newer",
      status: "setengah_jadi",
      created_at: "2026-10-25T03:00:00.000Z",
      price: 30000,
    });
    const alreadyPaid = makeOrder({
      id: "paid",
      status: "dibayar",
      payment_confirmed_at: "2026-10-21T03:00:00.000Z",
    });
    const halfButConfirmed = makeOrder({
      id: "confirmed",
      status: "setengah_jadi",
      payment_confirmed_at: "2026-10-26T03:00:00.000Z",
    });

    const stats = computeAdminStats(
      [oldest, newer, alreadyPaid, halfButConfirmed],
      { period: "bulan", now: NOW },
    );

    expect(stats.unpaidHalf.count).toBe(2);
    expect(stats.unpaidHalf.totalValue).toBe(75000);
    expect(stats.unpaidHalf.oldestDays).toBe(10);
  });

  it("menghitung pesanan kilat dan biaya halaman, serta menandai data lama", () => {
    const rush = makeOrder({
      id: "rush",
      pricing: makePricing({ rush: true, rush_surcharge: 15000 }),
      price: 45000,
    });
    const pageFee = makeOrder({
      id: "page-fee",
      pricing: makePricing({ page_surcharge: 10000, pages: 28 }),
      price: 40000,
    });
    const both = makeOrder({
      id: "both",
      pricing: makePricing({
        rush: true,
        rush_surcharge: 15000,
        page_surcharge: 5000,
        pages: 25,
      }),
      price: 50000,
    });
    const legacy = makeOrder({ id: "legacy", pricing: null });

    const stats = computeAdminStats([rush, pageFee, both, legacy], {
      period: "bulan",
      now: NOW,
    });

    expect(stats.rushOrders).toBe(2);
    expect(stats.pageSurchargeOrders).toBe(2);
    expect(stats.dataQuality.missingPricing).toBe(1);
  });

  it("melewati pesanan dengan tanggal dibuat tidak valid", () => {
    const broken = makeOrder({ id: "broken", created_at: "bukan-tanggal" });
    const valid = makeOrder({ id: "valid" });

    const stats = computeAdminStats([broken, valid], { period: "semua", now: NOW });

    expect(stats.ordersInPeriod).toBe(1);
    expect(stats.dataQuality.invalidCreatedAt).toBe(1);
  });
});

describe("isRevenueOrder", () => {
  it("mengenali pesanan yang sudah dibayar walau statusnya revisi", () => {
    expect(isRevenueOrder(makeOrder({ status: "dibayar" }))).toBe(true);
    expect(isRevenueOrder(makeOrder({ status: "selesai" }))).toBe(true);
    expect(
      isRevenueOrder(
        makeOrder({ status: "revisi", payment_confirmed_at: "2026-10-21T03:00:00.000Z" }),
      ),
    ).toBe(true);
    expect(isRevenueOrder(makeOrder({ status: "setengah_jadi" }))).toBe(false);
    expect(isRevenueOrder(makeOrder({ status: "baru" }))).toBe(false);
  });
});
