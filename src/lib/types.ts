import type { AttachmentMime } from "./attachments";

export type PackageId = "hemat" | "standar" | "plus" | "ppt";

export type OrderStatus =
  | "baru"
  | "diproses"
  | "setengah_jadi"
  | "dibayar"
  | "revisi"
  | "selesai"
  | "dibatalkan";

export interface StatusEvent {
  status: OrderStatus;
  at: string;
  note?: string;
}

export interface OrderAttachment {
  id: string;
  name: string;
  mime_type: AttachmentMime;
  size: number;
  storage_path: string;
  created_at: string;
}

/**
 * Rincian harga yang dihitung saat pesanan dibuat dan disimpan bersama
 * pesanan. Angka ini tidak ikut berubah kalau aturan harga katalog diubah
 * kemudian, jadi admin dan client selalu melihat nominal yang sama dengan
 * yang disetujui client.
 */
export interface OrderPricing {
  /** Harga paket saat pesanan dibuat. */
  base_price: number;
  /** Biaya tambahan jumlah halaman (0 untuk paket tanpa biaya halaman). */
  page_surcharge: number;
  /** Biaya kilat (0 kalau tenggat tidak masuk jendela kilat). */
  rush_surcharge: number;
  /** Jumlah halaman/slide yang dipilih client; null untuk pesanan lama. */
  pages: number | null;
  /** True kalau tenggat jatuh paling lambat 1 hari dari hari pemesanan. */
  rush: boolean;
  /** Total = base + page + rush; selalu sama dengan Order.price. */
  total: number;
}

export interface Order {
  id: string;
  tracking_code: string | null;
  created_at: string;
  package_id: PackageId;
  title: string;
  deadline: string;
  client_name: string;
  client_contact: string;
  instructions: string;
  sources: string;
  length: string;
  notes: string;
  price: number;
  /** Rincian harga saat pesanan dibuat; null untuk pesanan sebelum fitur ini. */
  pricing: OrderPricing | null;
  status: OrderStatus;
  revisions_quota: number;
  revisions_used: number;
  payment_confirmed_at: string | null;
  half_sent_at: string | null;
  history: StatusEvent[];
  attachments: OrderAttachment[];
}

export interface CreateOrderInput {
  id?: string;
  tracking_code?: string | null;
  package_id: PackageId;
  title: string;
  deadline: string;
  client_name?: string;
  client_contact: string;
  instructions?: string;
  sources?: string;
  /** Field teks lama; pesanan baru memakai `pricing.pages`. */
  length?: string;
  notes?: string;
  /** Total yang dihitung server; jangan pernah diisi dari input browser. */
  price?: number;
  /** Rincian harga hasil computePricing di server. */
  pricing?: OrderPricing | null;
  attachments?: OrderAttachment[];
}
