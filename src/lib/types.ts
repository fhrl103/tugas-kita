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
  length?: string;
  notes?: string;
  attachments?: OrderAttachment[];
}
