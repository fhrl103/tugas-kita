import type { OrderStatus } from "./types";

export const STATUS_META: Record<
  OrderStatus,
  { label: string; short: string; tone: string; description: string }
> = {
  baru: {
    label: "Pesanan baru",
    short: "Baru",
    tone: "bg-slate-100 text-slate-700 ring-slate-200",
    description: "Pesanan masuk dan menunggu mulai dikerjakan.",
  },
  diproses: {
    label: "Sedang dikerjakan",
    short: "Diproses",
    tone: "bg-sky-50 text-sky-700 ring-sky-200",
    description: "Pengerjaan sedang berjalan.",
  },
  setengah_jadi: {
    label: "Draf setengah dikirim",
    short: "Setengah jadi",
    tone: "bg-amber-50 text-amber-700 ring-amber-200",
    description:
      "Draf setengah (placeholder) sudah dikirim ke client. Menunggu pembayaran.",
  },
  dibayar: {
    label: "Pembayaran dikonfirmasi",
    short: "Dibayar",
    tone: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    description: "Pembayaran sudah dikonfirmasi manual oleh operator.",
  },
  revisi: {
    label: "Dalam revisi",
    short: "Revisi",
    tone: "bg-violet-50 text-violet-700 ring-violet-200",
    description: "Revisi sedang dikerjakan sesuai kuota paket.",
  },
  selesai: {
    label: "Selesai",
    short: "Selesai",
    tone: "bg-green-50 text-green-700 ring-green-200",
    description: "File final sudah dikirim ke client.",
  },
  dibatalkan: {
    label: "Dibatalkan",
    short: "Dibatalkan",
    tone: "bg-rose-50 text-rose-700 ring-rose-200",
    description: "Pesanan dibatalkan.",
  },
};

export const PUBLIC_FLOW: OrderStatus[] = [
  "baru",
  "diproses",
  "setengah_jadi",
  "dibayar",
  "revisi",
  "selesai",
];

export const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  baru: ["diproses", "dibatalkan"],
  diproses: ["setengah_jadi", "dibatalkan"],
  setengah_jadi: ["dibayar", "dibatalkan"],
  dibayar: ["revisi", "selesai"],
  revisi: ["selesai"],
  selesai: [],
  dibatalkan: [],
};

export const STATUS_ORDER: OrderStatus[] = [
  "baru",
  "diproses",
  "setengah_jadi",
  "dibayar",
  "revisi",
  "selesai",
  "dibatalkan",
];
