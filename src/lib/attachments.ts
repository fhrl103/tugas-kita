// Aturan lampiran dipakai bersama oleh browser dan server. Modul ini tidak
// boleh mengimpor Node API (fs/crypto) karena ikut dibundel ke komponen client.

export const ATTACHMENT_LIMITS = {
  maxFiles: 5,
  maxFileBytes: 4 * 1024 * 1024,
  maxTotalBytes: 15 * 1024 * 1024,
} as const;

export const ATTACHMENT_TYPE_BY_MIME = {
  "application/pdf": { extension: "pdf", label: "PDF" },
  "application/msword": { extension: "doc", label: "DOC" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    extension: "docx",
    label: "DOCX",
  },
  "image/jpeg": { extension: "jpg", label: "JPG" },
  "image/png": { extension: "png", label: "PNG" },
  "image/webp": { extension: "webp", label: "WebP" },
  "image/heic": { extension: "heic", label: "HEIC" },
  "image/heif": { extension: "heif", label: "HEIF" },
} as const;

export type AttachmentMime = keyof typeof ATTACHMENT_TYPE_BY_MIME;

function hasOwn(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

export function isAttachmentMime(value: string): value is AttachmentMime {
  return hasOwn(ATTACHMENT_TYPE_BY_MIME, value);
}

const MIME_ALIASES: Record<string, AttachmentMime> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "application/x-pdf": "application/pdf",
  "application/doc": "application/msword",
  "application/vnd.ms-word": "application/msword",
};

const EXTENSION_TO_MIME: Record<string, AttachmentMime> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

const ALLOWED_EXTENSIONS: Record<AttachmentMime, string[]> = {
  "application/pdf": ["pdf"],
  "application/msword": ["doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    "docx",
  ],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "image/heic": ["heic"],
  "image/heif": ["heif"],
};

export const ATTACHMENT_ACCEPT = [
  ...Object.keys(ATTACHMENT_TYPE_BY_MIME),
  ".pdf",
  ".doc",
  ".docx",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
].join(",");

export const ATTACHMENT_IMAGE_ACCEPT = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
].join(",");

export interface AttachmentCandidate {
  name: string;
  size: number;
  type: string;
}

export type AttachmentCandidateCheck =
  | { ok: true; mime: AttachmentMime }
  | { ok: false; error: string };

export type PreparedAttachment = {
  name: string;
  mime_type: AttachmentMime;
  size: number;
};

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const FORBIDDEN_NAME_CHARS = /[<>:"/\\|?*]/g;

/** Nama aman untuk pesan kesalahan; tidak dipakai sebagai path. */
export function attachmentDisplayName(name: string): string {
  const cleaned = name.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "file";
  return cleaned.length > 80 ? `${cleaned.slice(0, 77)}...` : cleaned;
}

export function attachmentExtension(mime: AttachmentMime): string {
  return ATTACHMENT_TYPE_BY_MIME[mime].extension;
}

export function attachmentLabel(mime: string): string {
  return isAttachmentMime(mime)
    ? ATTACHMENT_TYPE_BY_MIME[mime].label
    : "File tidak dikenal";
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;

  const units = ["KB", "MB", "GB"] as const;
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  return `${new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 1,
  }).format(value)} ${units[unit]}`;
}

/**
 * Menentukan jenis file dari informasi yang dikirim browser. Ini hanya untuk
 * umpan balik cepat; server tetap memeriksa isi file dan mengabaikan nilai ini.
 */
export function resolveDeclaredMime(
  candidate: Pick<AttachmentCandidate, "name" | "type">,
): AttachmentMime | null {
  const declared = candidate.type.split(";")[0]?.trim().toLowerCase();
  if (declared) {
    if (isAttachmentMime(declared)) {
      return declared;
    }
    if (hasOwn(MIME_ALIASES, declared)) {
      return MIME_ALIASES[declared];
    }
  }

  const extension = candidate.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return extension && hasOwn(EXTENSION_TO_MIME, extension)
    ? EXTENSION_TO_MIME[extension]
    : null;
}

/** Pemeriksaan cepat di browser. Server mengulang semuanya dari isi file. */
export function checkAttachmentCandidate(
  candidate: AttachmentCandidate,
  existing: AttachmentCandidate[],
): AttachmentCandidateCheck {
  const name = attachmentDisplayName(candidate.name);

  if (!Number.isFinite(candidate.size) || candidate.size <= 0) {
    return {
      ok: false,
      error: `File "${name}" kosong dan tidak bisa dilampirkan.`,
    };
  }

  if (candidate.size > ATTACHMENT_LIMITS.maxFileBytes) {
    return {
      ok: false,
      error: `File "${name}" ditolak: ukuran melebihi batas ${formatFileSize(
        ATTACHMENT_LIMITS.maxFileBytes,
      )} per file.`,
    };
  }

  if (existing.length >= ATTACHMENT_LIMITS.maxFiles) {
    return {
      ok: false,
      error: `Maksimal ${ATTACHMENT_LIMITS.maxFiles} lampiran per pesanan.`,
    };
  }

  const total = existing.reduce((sum, file) => sum + file.size, 0);
  if (total + candidate.size > ATTACHMENT_LIMITS.maxTotalBytes) {
    return {
      ok: false,
      error: `Total ukuran lampiran melebihi ${formatFileSize(
        ATTACHMENT_LIMITS.maxTotalBytes,
      )}.`,
    };
  }

  const mime = resolveDeclaredMime(candidate);
  if (!mime) {
    return {
      ok: false,
      error: `File "${name}" ditolak: format tidak didukung. Gunakan PDF, Word, JPG, PNG, WebP, HEIC, atau HEIF.`,
    };
  }

  return { ok: true, mime };
}

/**
 * Membersihkan nama file untuk ditampilkan dan diunduh. Path penyimpanan
 * selalu memakai UUID, jadi nama ini tidak pernah menentukan lokasi file.
 */
export function sanitizeAttachmentName(
  rawName: string,
  mime: AttachmentMime,
): string {
  const extension = attachmentExtension(mime);
  const leaf = (rawName.split(/[\\/]/).pop() ?? "").normalize("NFC");
  const cleaned = leaf
    .replace(CONTROL_CHARS, "")
    .replace(FORBIDDEN_NAME_CHARS, "_")
    .replace(/\s+/g, " ")
    .trim();

  const currentExtension = cleaned
    .toLowerCase()
    .match(/\.([a-z0-9]+)$/)?.[1];

  let base =
    currentExtension &&
    ALLOWED_EXTENSIONS[mime].includes(currentExtension)
      ? cleaned.slice(0, -(currentExtension.length + 1))
      : cleaned.replace(/\.[a-z0-9]{1,8}$/i, "");

  base = base.replace(/^[.\s]+|[.\s]+$/g, "").trim();
  if (!base) base = "lampiran";

  const maxBaseLength = Math.max(1, 120 - (extension.length + 1));
  if ([...base].length > maxBaseLength) {
    base = [...base].slice(0, maxBaseLength).join("").trim();
  }
  if (!base) base = "lampiran";

  return `${base}.${extension}`;
}

/** Header unduhan yang aman, termasuk nama non-ASCII menurut RFC 5987. */
export function attachmentContentDisposition(name: string): string {
  const ascii =
    name.replace(/[\r\n"]/g, "_").replace(/[^\x20-\x7E]/g, "_") || "lampiran";
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

function matchesAt(
  bytes: Uint8Array,
  signature: readonly number[],
  offset = 0,
): boolean {
  if (offset < 0 || offset + signature.length > bytes.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function findAscii(
  bytes: Uint8Array,
  text: string,
  end = bytes.length,
): boolean {
  const needle = Array.from(text, (char) => char.charCodeAt(0));
  const limit = Math.min(end, bytes.length);
  for (let offset = 0; offset + needle.length <= limit; offset += 1) {
    if (matchesAt(bytes, needle, offset)) return true;
  }
  return false;
}

function findUtf16Le(bytes: Uint8Array, text: string): boolean {
  const needle: number[] = [];
  for (const char of text) {
    const code = char.charCodeAt(0);
    needle.push(code & 0xff, code >> 8);
  }
  for (let offset = 0; offset + needle.length <= bytes.length; offset += 1) {
    if (matchesAt(bytes, needle, offset)) return true;
  }
  return false;
}

function readUint16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  if (offset < 0 || offset + length > bytes.length) return "";
  let value = "";
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(bytes[offset + index]);
  }
  return value;
}

/**
 * Membaca entri central directory ZIP tanpa mengekstrak isinya. Dipakai untuk
 * memastikan file yang mengaku DOCX benar-benar punya struktur dokumen Word.
 */
function zipEntryNames(bytes: Uint8Array): string[] | null {
  if (!matchesAt(bytes, [0x50, 0x4b, 0x03, 0x04])) return null;

  const maxCommentLength = 0xffff;
  const minimumEocd = 22;
  const searchStart = Math.max(0, bytes.length - (maxCommentLength + minimumEocd));

  let eocd = -1;
  for (let offset = bytes.length - minimumEocd; offset >= searchStart; offset -= 1) {
    if (matchesAt(bytes, [0x50, 0x4b, 0x05, 0x06], offset)) {
      eocd = offset;
      break;
    }
  }
  if (eocd < 0 || eocd + minimumEocd > bytes.length) return null;

  const entryCount = readUint16(bytes, eocd + 10);
  const directoryOffset = readUint32(bytes, eocd + 16);
  if (
    entryCount === 0 ||
    entryCount === 0xffff ||
    directoryOffset === 0xffffffff
  ) {
    return null;
  }

  const names: string[] = [];
  let offset = directoryOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (
      offset + 46 > bytes.length ||
      !matchesAt(bytes, [0x50, 0x4b, 0x01, 0x02], offset)
    ) {
      return null;
    }

    const nameLength = readUint16(bytes, offset + 28);
    const extraLength = readUint16(bytes, offset + 30);
    const commentLength = readUint16(bytes, offset + 32);
    const nameStart = offset + 46;
    const nameEnd = nameStart + nameLength;
    if (nameEnd > bytes.length) return null;

    names.push(
      new TextDecoder("utf-8", { fatal: false }).decode(
        bytes.subarray(nameStart, nameEnd),
      ),
    );
    offset = nameEnd + extraLength + commentLength;
  }

  return names;
}

function sniffIsoBmffImage(bytes: Uint8Array): AttachmentMime | null {
  if (bytes.length < 16 || readAscii(bytes, 4, 4) !== "ftyp") return null;

  let boxSize = readUint32BE(bytes, 0);
  let brandsStart = 8;

  if (boxSize === 0) {
    boxSize = bytes.length;
  } else if (boxSize === 1) {
    if (bytes.length < 24) return null;
    boxSize = readUint32BE(bytes, 8) * 2 ** 32 + readUint32BE(bytes, 12);
    brandsStart = 16;
  }

  if (boxSize < brandsStart + 8 || boxSize > bytes.length) return null;

  const brands = new Set<string>();
  for (let offset = brandsStart; offset + 4 <= boxSize; offset += 4) {
    brands.add(readAscii(bytes, offset, 4));
  }

  // AVIF juga memakai container HEIF. Jangan sampai AVIF lolos sebagai HEIF.
  if (brands.has("avif") || brands.has("avis")) return null;

  const majorBrand = readAscii(bytes, brandsStart, 4);
  const heicBrands = ["heic", "heix", "hevc", "hevx"];
  const heifBrands = ["heim", "heis", "hevm", "hevs"];

  if (heicBrands.includes(majorBrand)) return "image/heic";
  if (heifBrands.includes(majorBrand)) return "image/heif";

  if (majorBrand === "mif1" || majorBrand === "msf1") {
    if (heicBrands.some((brand) => brands.has(brand))) return "image/heic";
    if (heifBrands.some((brand) => brands.has(brand))) return "image/heif";
    return "image/heif";
  }

  return null;
}

/**
 * Mendeteksi tipe dari isi file, bukan dari nama atau MIME yang dikirim
 * browser. Mengembalikan null untuk format yang tidak diizinkan.
 */
export function sniffAttachmentType(bytes: Uint8Array): AttachmentMime | null {
  if (bytes.length === 0) return null;

  if (findAscii(bytes, "%PDF-", Math.min(1024, bytes.length))) {
    return "application/pdf";
  }

  // OLE compound file + stream WordDocument = dokumen Word lama (.doc).
  if (
    matchesAt(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) &&
    findUtf16Le(bytes, "WordDocument")
  ) {
    return "application/msword";
  }

  if (matchesAt(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    const entries = zipEntryNames(bytes);
    const hasRequiredEntries =
      entries !== null
        ? entries.includes("[Content_Types].xml") &&
          entries.includes("word/document.xml")
        : findAscii(bytes, "[Content_Types].xml") &&
          findAscii(bytes, "word/document.xml");

    if (hasRequiredEntries) {
      // Dokumen ber-makro tidak dianggap DOCX biasa.
      if (entries?.some((name) => name.includes("vbaProject.bin"))) {
        return null;
      }
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }
  }

  if (matchesAt(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (
    matchesAt(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return "image/png";
  }
  if (
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return "image/webp";
  }

  return sniffIsoBmffImage(bytes);
}

export type PrepareAttachmentResult =
  | { ok: true; value: PreparedAttachment }
  | { ok: false; error: string };

/** Validasi lengkap file di server sebelum disimpan. */
export function prepareAttachment(
  bytes: Uint8Array,
  originalName: string,
): PrepareAttachmentResult {
  const name = attachmentDisplayName(originalName);

  if (bytes.byteLength === 0) {
    return {
      ok: false,
      error: `File "${name}" kosong dan tidak bisa dilampirkan.`,
    };
  }

  if (bytes.byteLength > ATTACHMENT_LIMITS.maxFileBytes) {
    return {
      ok: false,
      error: `File "${name}" ditolak: ukuran melebihi batas ${formatFileSize(
        ATTACHMENT_LIMITS.maxFileBytes,
      )} per file.`,
    };
  }

  const mime = sniffAttachmentType(bytes);
  if (!mime) {
    return {
      ok: false,
      error: `File "${name}" ditolak: isi file bukan PDF, Word, atau gambar yang didukung.`,
    };
  }

  return {
    ok: true,
    value: {
      name: sanitizeAttachmentName(originalName, mime),
      mime_type: mime,
      size: bytes.byteLength,
    },
  };
}
