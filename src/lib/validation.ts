import { getPackage } from "./packages";
import type { CreateOrderInput } from "./types";

export const ORDER_LIMITS = {
  title: 200,
  clientName: 100,
  length: 100,
  instructions: 5000,
  sources: 5000,
  notes: 2000,
  contact: 20,
} as const;

const MAX_DEADLINE_DAYS = 365;
const JAKARTA_TZ = "Asia/Jakarta";

// Karakter kontrol (kecuali tab, LF, CR) tidak punya tempat di form pesanan.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

// Panjang dihitung per code point agar emoji tidak terhitung dua kali.
function codePointLength(value: string): number {
  return [...value].length;
}

/**
 * Membersihkan teks dari karakter kontrol. Mode satu baris merapikan spasi
 * dan baris baru; mode multiline mempertahankan paragraf.
 */
export function cleanText(value: string, multiline = false): string {
  const stripped = value.replace(CONTROL_CHARS, "");
  const normalized = multiline
    ? stripped.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n")
    : stripped.replace(/\s+/g, " ");
  return normalized.trim();
}

/**
 * Hanya nomor seluler Indonesia (08xxxxxxxx). Menerima +62, 62, atau 0 di
 * depan dan mengembalikan bentuk kanonik 08xxxxxxxxxx.
 */
export function normalizeIndonesianPhone(input: string): string | null {
  let digits = input.replace(/[\s\-.()]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith("62")) digits = `0${digits.slice(2)}`;
  if (!digits.startsWith("08")) return null;
  if (digits.length < 10 || digits.length > 13) return null;
  return digits;
}

function jakartaDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}

/**
 * Tenggat harus tanggal kalender yang valid, tidak lewat (dihitung menurut
 * zona waktu Indonesia), dan maksimal 1 tahun ke depan.
 */
export function validateDeadline(
  value: string,
  now: Date,
): ValidationResult<string> {
  if (!value) return fail("Tenggat waktu wajib diisi.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return fail("Format tenggat waktu tidak valid.");
  }

  const [year, month, day] = value.split("-").map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return fail("Format tenggat waktu tidak valid.");
  }

  const today = jakartaDate(now);
  if (value < today) return fail("Tenggat waktu tidak boleh sudah lewat.");
  if (value > addDays(today, MAX_DEADLINE_DAYS)) {
    return fail("Tenggat waktu maksimal 1 tahun dari sekarang.");
  }

  return { ok: true, value };
}

export interface RawOrderFields {
  package_id: string;
  title: string;
  deadline: string;
  client_name: string;
  client_contact: string;
  instructions: string;
  sources: string;
  length: string;
  notes: string;
}

function checkMax(value: string, max: number, label: string): string | null {
  return codePointLength(value) > max
    ? `${label} maksimal ${max} karakter.`
    : null;
}

/**
 * Validasi lengkap untuk pesanan. Dijalankan di server, karena validasi di
 * browser bisa dilewati dengan mengirim request langsung.
 */
export function validateOrderFields(
  raw: RawOrderFields,
  now: Date,
): ValidationResult<CreateOrderInput> {
  const pkg = getPackage(raw.package_id);
  if (!pkg) return fail("Paket yang dipilih tidak valid.");

  const title = cleanText(raw.title);
  if (!title) return fail("Judul atau topik wajib diisi.");
  const titleError = checkMax(title, ORDER_LIMITS.title, "Judul");
  if (titleError) return fail(titleError);

  const deadline = validateDeadline(raw.deadline.trim(), now);
  if (!deadline.ok) return deadline;

  const contactRaw = raw.client_contact.trim();
  if (!contactRaw) {
    return fail(
      "Nomor WhatsApp wajib diisi supaya kami bisa mengirim draf dan progres.",
    );
  }
  const invalidPhone =
    "Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx.";
  if (codePointLength(contactRaw) > ORDER_LIMITS.contact) {
    return fail(invalidPhone);
  }
  const contact = normalizeIndonesianPhone(contactRaw);
  if (!contact) return fail(invalidPhone);

  const clientName = cleanText(raw.client_name);
  const instructions = cleanText(raw.instructions, true);
  const sources = cleanText(raw.sources, true);
  const length = cleanText(raw.length);
  const notes = cleanText(raw.notes, true);

  const limitError =
    checkMax(clientName, ORDER_LIMITS.clientName, "Nama") ??
    checkMax(length, ORDER_LIMITS.length, "Panjang tulisan") ??
    checkMax(instructions, ORDER_LIMITS.instructions, "Instruksi dosen") ??
    checkMax(sources, ORDER_LIMITS.sources, "Sumber wajib") ??
    checkMax(notes, ORDER_LIMITS.notes, "Catatan tambahan");
  if (limitError) return fail(limitError);

  return {
    ok: true,
    value: {
      package_id: pkg.id,
      title,
      deadline: deadline.value,
      client_name: clientName,
      client_contact: contact,
      instructions,
      sources,
      length,
      notes,
    },
  };
}
