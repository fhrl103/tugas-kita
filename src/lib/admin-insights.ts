import { addDaysIso, daysBetweenIso, isIsoCalendarDate, jakartaDate } from "./dates";
import { PACKAGES } from "./packages";
import { STATUS_ORDER } from "./status";
import type { Order, OrderStatus, PackageId } from "./types";

// Semua perhitungan di file ini murni (tanpa akses jaringan/berkas) supaya
// bisa diuji langsung: penanda tenggat dan ringkasan statistik admin.

export type DeadlineTone = "terlambat" | "hari_ini" | "besok" | "dua_hari";

export interface DeadlineMarker {
  tone: DeadlineTone;
  /** Teks lengkap; sengaja deskriptif supaya tidak bergantung warna saja. */
  label: string;
  /** Selisih hari kalender (negatif berarti sudah lewat). */
  days: number;
}

/** Pesanan yang masih butuh perhatian; selesai/dibatalkan tidak dipantau. */
const CLOSED_STATUSES: readonly OrderStatus[] = ["selesai", "dibatalkan"];

export function isOpenOrder(status: OrderStatus): boolean {
  return !CLOSED_STATUSES.includes(status);
}

/**
 * Penanda tenggat untuk pesanan yang belum selesai. Hanya muncul untuk
 * tenggat hari ini, besok, dua hari lagi, atau yang sudah lewat; selebihnya
 * null supaya daftar tidak penuh label.
 *
 * `todayIso` adalah tanggal kalender Jakarta (lihat `jakartaDate`), bukan
 * tanggal UTC, supaya batas hari mengikuti WIB.
 */
export function deadlineMarker(
  order: Pick<Order, "status" | "deadline">,
  todayIso: string,
): DeadlineMarker | null {
  if (!isOpenOrder(order.status)) return null;

  const days = daysBetweenIso(todayIso, order.deadline);
  if (!Number.isFinite(days)) return null;

  if (days < 0) {
    const overdueDays = Math.abs(days);
    return {
      tone: "terlambat",
      label: `Terlambat ${overdueDays} hari`,
      days,
    };
  }
  if (days === 0) {
    return { tone: "hari_ini", label: "Jatuh tempo hari ini", days };
  }
  if (days === 1) {
    return { tone: "besok", label: "Jatuh tempo besok", days };
  }
  if (days === 2) {
    return { tone: "dua_hari", label: "Sisa 2 hari", days };
  }
  return null;
}

export type OrderSort = "terbaru" | "tenggat";

export const ORDER_SORTS: readonly {
  id: OrderSort;
  label: string;
  hint: string;
}[] = [
  {
    id: "terbaru",
    label: "Terbaru",
    hint: "Pesanan yang paling baru dibuat di atas.",
  },
  {
    id: "tenggat",
    label: "Paling mendesak",
    hint: "Tenggat terdekat di atas; pesanan selesai/dibatalkan di bawah.",
  },
];

export function parseOrderSort(value: string | undefined): OrderSort {
  return value === "tenggat" ? "tenggat" : "terbaru";
}

/** Tanggal ISO yang tidak valid ditaruh paling bawah saat mengurutkan. */
const LAST_DEADLINE = "9999-12-31";

export function sortOrders(orders: Order[], sort: OrderSort): Order[] {
  const list = [...orders];

  if (sort === "terbaru") {
    return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  return list.sort((a, b) => {
    const openDiff = Number(isOpenOrder(b.status)) - Number(isOpenOrder(a.status));
    if (openDiff !== 0) return openDiff;

    const deadlineA = isIsoCalendarDate(a.deadline) ? a.deadline : LAST_DEADLINE;
    const deadlineB = isIsoCalendarDate(b.deadline) ? b.deadline : LAST_DEADLINE;
    if (deadlineA !== deadlineB) return deadlineA < deadlineB ? -1 : 1;

    return b.created_at.localeCompare(a.created_at);
  });
}

/** Pesanan kilat dikenali dari rincian harga; pesanan lama tidak punya. */
export function isRushOrder(order: Order): boolean {
  return order.pricing?.rush === true;
}

export function rushOrderCount(orders: Order[]): number {
  return orders.filter(isRushOrder).length;
}

export function filterRushOrders(orders: Order[]): Order[] {
  return orders.filter(isRushOrder);
}

export type StatsPeriod = "bulan" | "30hari" | "semua";

export const STATS_PERIODS: readonly {
  id: StatsPeriod;
  label: string;
  description: string;
}[] = [
  {
    id: "bulan",
    label: "Bulan ini",
    description: "Sejak tanggal 1 bulan berjalan menurut WIB.",
  },
  {
    id: "30hari",
    label: "30 hari terakhir",
    description: "Termasuk hari ini, dihitung per hari kalender WIB.",
  },
  {
    id: "semua",
    label: "Semua",
    description: "Seluruh pesanan yang tersimpan.",
  },
];

export function parseStatsPeriod(value: string | undefined): StatsPeriod {
  return value === "30hari" || value === "semua" ? value : "bulan";
}

export interface DateRange {
  start: string;
  end: string;
}

/** Rentang tanggal kalender (WIB) untuk periode statistik. */
export function statsPeriodRange(
  period: StatsPeriod,
  now: Date,
): DateRange | null {
  if (period === "semua") return null;

  const end = jakartaDate(now);
  if (period === "bulan") {
    return { start: `${end.slice(0, 7)}-01`, end };
  }
  return { start: addDaysIso(end, -29), end };
}

export interface PackageRevenue {
  package_id: PackageId;
  name: string;
  orders: number;
  revenue: number;
}

export interface StatusCount {
  status: OrderStatus;
  count: number;
}

export interface AdminStats {
  period: StatsPeriod;
  range: DateRange | null;
  /** Pesanan yang dibuat pada periode ini dan tanggalnya terbaca. */
  ordersInPeriod: number;
  revenue: {
    total: number;
    orders: number;
    byPackage: PackageRevenue[];
  };
  statusCounts: StatusCount[];
  completion: {
    /** Rata-rata hari dari dibuat sampai selesai; null kalau belum ada. */
    averageDays: number | null;
    samples: number;
    /** Pesanan selesai tanpa riwayat waktu selesai yang bisa dipakai. */
    skipped: number;
  };
  unpaidHalf: {
    count: number;
    totalValue: number;
    /** Umur pesanan terlama (hari sejak dibuat); null kalau tidak ada. */
    oldestDays: number | null;
  };
  rushOrders: number;
  pageSurchargeOrders: number;
  /** Data yang tidak lengkap, dilaporkan terpisah agar angka tetap jujur. */
  dataQuality: {
    /** Pesanan pada periode ini tanpa rincian harga (pesanan lama). */
    missingPricing: number;
    /** Pesanan dengan tanggal dibuat tidak valid; dilewati sepenuhnya. */
    invalidCreatedAt: number;
  };
}

/**
 * Pesanan dianggap sudah menghasilkan pendapatan kalau statusnya dibayar,
 * selesai, atau pembayarannya sudah pernah dikonfirmasi (mis. sedang revisi).
 * Nominal memakai `price` yang tersimpan saat pesanan dibuat.
 */
export function isRevenueOrder(order: Order): boolean {
  return (
    order.status === "dibayar" ||
    order.status === "selesai" ||
    order.payment_confirmed_at !== null
  );
}

/** Tanggal kalender Jakarta saat pesanan dibuat; null kalau tidak valid. */
export function orderCreatedDate(order: Pick<Order, "created_at">): string | null {
  const date = new Date(order.created_at);
  if (Number.isNaN(date.getTime())) return null;
  return jakartaDate(date);
}

function inRange(
  createdDate: string | null,
  range: DateRange | null,
): boolean {
  if (!createdDate) return false;
  if (!range) return true;
  return createdDate >= range.start && createdDate <= range.end;
}

/**
 * Riwayat selesai paling awal. Pesanan lama bisa punya status selesai tanpa
 * event yang tercatat; itu dihitung sebagai data tidak lengkap, bukan nol.
 */
function finishedAt(order: Order): Date | null {
  const event = order.history.find((item) => item.status === "selesai");
  if (!event) return null;
  const at = new Date(event.at);
  return Number.isNaN(at.getTime()) ? null : at;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeAdminStats(
  orders: Order[],
  options: { period: StatsPeriod; now: Date },
): AdminStats {
  const { period, now } = options;
  const range = statsPeriodRange(period, now);
  const today = jakartaDate(now);

  const inPeriod: Order[] = [];
  let invalidCreatedAt = 0;

  for (const order of orders) {
    const createdDate = orderCreatedDate(order);
    if (!createdDate) {
      invalidCreatedAt += 1;
      continue;
    }
    if (inRange(createdDate, range)) inPeriod.push(order);
  }

  const revenueByPackage: PackageRevenue[] = PACKAGES.map((pkg) => ({
    package_id: pkg.id,
    name: pkg.name,
    orders: 0,
    revenue: 0,
  }));
  const revenueIndex = new Map(
    revenueByPackage.map((entry) => [entry.package_id, entry]),
  );

  let revenueTotal = 0;
  let revenueOrders = 0;
  let rushOrders = 0;
  let pageSurchargeOrders = 0;
  let missingPricing = 0;
  let completionSamples = 0;
  let completionSkipped = 0;
  let completionTotal = 0;

  let unpaidCount = 0;
  let unpaidValue = 0;
  let unpaidOldest: number | null = null;

  for (const order of inPeriod) {
    if (isRevenueOrder(order)) {
      revenueOrders += 1;
      revenueTotal += order.price;
      const entry = revenueIndex.get(order.package_id);
      if (entry) {
        entry.orders += 1;
        entry.revenue += order.price;
      }
    }

    if (!order.pricing) {
      missingPricing += 1;
    } else {
      if (order.pricing.rush) rushOrders += 1;
      if (order.pricing.page_surcharge > 0) pageSurchargeOrders += 1;
    }

    if (order.status === "setengah_jadi" && !order.payment_confirmed_at) {
      unpaidCount += 1;
      unpaidValue += order.price;
      const createdDate = orderCreatedDate(order);
      if (createdDate) {
        const age = Math.max(0, daysBetweenIso(createdDate, today));
        unpaidOldest = unpaidOldest === null ? age : Math.max(unpaidOldest, age);
      }
    }

    if (order.status === "selesai") {
      const finished = finishedAt(order);
      const created = new Date(order.created_at);
      if (!finished) {
        completionSkipped += 1;
      } else {
        const days = (finished.getTime() - created.getTime()) / MS_PER_DAY;
        if (days < 0) {
          completionSkipped += 1;
        } else {
          completionSamples += 1;
          completionTotal += days;
        }
      }
    }
  }

  const statusCounts: StatusCount[] = STATUS_ORDER.map((status) => ({
    status,
    count: inPeriod.filter((order) => order.status === status).length,
  }));

  return {
    period,
    range,
    ordersInPeriod: inPeriod.length,
    revenue: {
      total: revenueTotal,
      orders: revenueOrders,
      byPackage: revenueByPackage,
    },
    statusCounts,
    completion: {
      averageDays:
        completionSamples > 0
          ? roundOneDecimal(completionTotal / completionSamples)
          : null,
      samples: completionSamples,
      skipped: completionSkipped,
    },
    unpaidHalf: {
      count: unpaidCount,
      totalValue: unpaidValue,
      oldestDays: unpaidOldest,
    },
    rushOrders,
    pageSurchargeOrders,
    dataQuality: { missingPricing, invalidCreatedAt },
  };
}
