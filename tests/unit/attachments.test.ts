import { describe, expect, it } from "vitest";
import {
  ATTACHMENT_LIMITS,
  attachmentContentDisposition,
  attachmentExtension,
  attachmentLabel,
  checkAttachmentCandidate,
  formatFileSize,
  prepareAttachment,
  resolveDeclaredMime,
  sanitizeAttachmentName,
  sniffAttachmentType,
} from "@/lib/attachments";

function writeUint16LE(value: number): Buffer {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value, 0);
  return buffer;
}

function writeUint32LE(value: number): Buffer {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value, 0);
  return buffer;
}

/** ZIP minimal tanpa kompresi; cukup untuk menguji pembacaan central directory. */
function makeZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const content = Buffer.from(entry.content, "utf8");

    const local = Buffer.concat([
      writeUint32LE(0x04034b50),
      writeUint16LE(20),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint32LE(0),
      writeUint32LE(content.length),
      writeUint32LE(content.length),
      writeUint16LE(name.length),
      writeUint16LE(0),
      name,
      content,
    ]);

    const central = Buffer.concat([
      writeUint32LE(0x02014b50),
      writeUint16LE(20),
      writeUint16LE(20),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint32LE(0),
      writeUint32LE(content.length),
      writeUint32LE(content.length),
      writeUint16LE(name.length),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint16LE(0),
      writeUint32LE(0),
      writeUint32LE(offset),
      name,
    ]);

    localParts.push(local);
    centralParts.push(central);
    offset += local.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.concat([
    writeUint32LE(0x06054b50),
    writeUint16LE(0),
    writeUint16LE(0),
    writeUint16LE(entries.length),
    writeUint16LE(entries.length),
    writeUint32LE(centralDirectory.length),
    writeUint32LE(offset),
    writeUint16LE(0),
  ]);

  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

function makeDocx(extraEntries: Array<{ name: string; content: string }> = []) {
  return makeZip([
    { name: "[Content_Types].xml", content: "<Types />" },
    { name: "word/document.xml", content: "<document />" },
    ...extraEntries,
  ]);
}

function makeHeic(major: string, compatible: string): Buffer {
  const box = Buffer.alloc(24);
  box.writeUInt32BE(24, 0);
  box.write("ftyp", 4, "ascii");
  box.write(major, 8, "ascii");
  box.writeUInt32BE(0, 12);
  box.write(compatible, 16, "ascii");
  box.write("mif1", 20, "ascii");
  return box;
}

function makeDoc(): Buffer {
  const signature = Buffer.from([
    0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
  ]);
  const streamName = Buffer.from("WordDocument", "utf16le");
  return Buffer.concat([signature, Buffer.alloc(32), streamName]);
}

const PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF\n");

describe("batas lampiran", () => {
  it("memakai batas yang disepakati", () => {
    expect(ATTACHMENT_LIMITS.maxFiles).toBe(5);
    expect(ATTACHMENT_LIMITS.maxFileBytes).toBe(4 * 1024 * 1024);
    expect(ATTACHMENT_LIMITS.maxTotalBytes).toBe(15 * 1024 * 1024);
  });

  it("menampilkan ukuran file dalam format Indonesia", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1024)).toBe("1 KB");
    expect(formatFileSize(4 * 1024 * 1024)).toBe("4 MB");
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe("1,5 MB");
  });

  it("menolak file kosong", () => {
    const result = checkAttachmentCandidate(
      { name: "kosong.pdf", size: 0, type: "application/pdf" },
      [],
    );
    expect(result).toEqual({
      ok: false,
      error: 'File "kosong.pdf" kosong dan tidak bisa dilampirkan.',
    });
  });

  it("menolak file melebihi 4 MB", () => {
    const result = checkAttachmentCandidate(
      {
        name: "besar.pdf",
        size: ATTACHMENT_LIMITS.maxFileBytes + 1,
        type: "application/pdf",
      },
      [],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("melebihi batas 4 MB");
  });

  it("menolak file keenam", () => {
    const existing = Array.from({ length: 5 }, (_, index) => ({
      name: `file-${index}.pdf`,
      size: 1024,
      type: "application/pdf",
    }));
    const result = checkAttachmentCandidate(
      { name: "keenam.pdf", size: 1024, type: "application/pdf" },
      existing,
    );
    expect(result).toEqual({
      ok: false,
      error: "Maksimal 5 lampiran per pesanan.",
    });
  });

  it("menolak kalau total ukuran melebihi 15 MB", () => {
    const existing = Array.from({ length: 4 }, (_, index) => ({
      name: `file-${index}.pdf`,
      size: ATTACHMENT_LIMITS.maxFileBytes,
      type: "application/pdf",
    }));
    const result = checkAttachmentCandidate(
      {
        name: "tambahan.pdf",
        size: 1024 * 1024,
        type: "application/pdf",
      },
      existing,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("Total ukuran lampiran");
  });

  it("menerima PDF dengan MIME yang dikirim browser", () => {
    expect(
      checkAttachmentCandidate(
        { name: "tugas.pdf", size: 1024, type: "application/pdf" },
        [],
      ),
    ).toEqual({ ok: true, mime: "application/pdf" });
  });

  it("memakai ekstensi saat browser mengirim MIME kosong", () => {
    expect(
      resolveDeclaredMime({ name: "TUGAS.DOCX", type: "" }),
    ).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
  });

  it("menolak format yang tidak didukung", () => {
    const result = checkAttachmentCandidate(
      { name: "program.exe", size: 1024, type: "application/x-msdownload" },
      [],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("format tidak didukung");
  });
});

describe("deteksi tipe dari isi file", () => {
  it("mendeteksi PDF", () => {
    expect(sniffAttachmentType(PDF)).toBe("application/pdf");
  });

  it("mendeteksi DOC lama dari OLE + stream WordDocument", () => {
    expect(sniffAttachmentType(makeDoc())).toBe("application/msword");
  });

  it("mendeteksi DOCX dari struktur ZIP-nya", () => {
    expect(sniffAttachmentType(makeDocx())).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
  });

  it("menolak ZIP biasa dan DOCX ber-makro", () => {
    expect(
      sniffAttachmentType(
        makeZip([{ name: "readme.txt", content: "halo" }]),
      ),
    ).toBeNull();
    expect(
      sniffAttachmentType(
        makeDocx([{ name: "word/vbaProject.bin", content: "macro" }]),
      ),
    ).toBeNull();
  });

  it("mendeteksi JPEG, PNG, dan WebP", () => {
    expect(sniffAttachmentType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      "image/jpeg",
    );
    expect(
      sniffAttachmentType(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe("image/png");
    expect(
      sniffAttachmentType(
        Buffer.concat([
          Buffer.from("RIFF", "ascii"),
          Buffer.from([0, 0, 0, 0]),
          Buffer.from("WEBP", "ascii"),
        ]),
      ),
    ).toBe("image/webp");
  });

  it("mendeteksi HEIC dan HEIF", () => {
    expect(sniffAttachmentType(makeHeic("heic", "mif1"))).toBe("image/heic");
    expect(sniffAttachmentType(makeHeic("mif1", "heim"))).toBe("image/heif");
  });

  it("secara eksplisit menolak AVIF", () => {
    expect(sniffAttachmentType(makeHeic("avif", "mif1"))).toBeNull();
    expect(sniffAttachmentType(makeHeic("mif1", "avif"))).toBeNull();
  });

  it("menolak konten palsu dan file kosong", () => {
    expect(
      sniffAttachmentType(Buffer.from("<html>bukan pdf</html>")),
    ).toBeNull();
    expect(sniffAttachmentType(new Uint8Array())).toBeNull();
  });
});

describe("validasi server", () => {
  it("mengabaikan nama file palsu dan memakai isi sebagai sumber kebenaran", () => {
    const result = prepareAttachment(
      Buffer.from("<html>bukan pdf</html>"),
      "tugas.pdf",
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("isi file bukan");
  });

  it("membersihkan nama file tanpa mengubah isi", () => {
    const result = prepareAttachment(PDF, "../../Laporan Final.PDF");
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.mime_type).toBe("application/pdf");
    expect(result.value.name).toBe("Laporan Final.pdf");
    expect(result.value.size).toBe(PDF.byteLength);
  });

  it("menambahkan ekstensi kanonik bila nama tidak sesuai", () => {
    const result = prepareAttachment(PDF, "laporan.docx");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.name).toBe("laporan.pdf");
  });

  it("menolak file kosong dan file terlalu besar di server", () => {
    expect(prepareAttachment(new Uint8Array(), "kosong.pdf").ok).toBe(false);
    expect(
      prepareAttachment(
        new Uint8Array(ATTACHMENT_LIMITS.maxFileBytes + 1),
        "besar.pdf",
      ).ok,
    ).toBe(false);
  });
});

describe("nama file dan header unduhan", () => {
  it("menghapus path, karakter kontrol, dan karakter terlarang", () => {
    expect(
      sanitizeAttachmentName('..\\..\\evil<path>.pdf', "application/pdf"),
    ).toBe("evil_path_.pdf");
    expect(
      sanitizeAttachmentName('a<b>:"c.pdf', "application/pdf"),
    ).toBe("a_b___c.pdf");
    expect(sanitizeAttachmentName("....pdf", "application/pdf")).toBe(
      "lampiran.pdf",
    );
    expect(sanitizeAttachmentName("   ", "image/jpeg")).toBe("lampiran.jpg");
  });

  it("mempertahankan nama Unicode yang aman", () => {
    expect(
      sanitizeAttachmentName("Ringkasan Tugas – Bagian 1.docx", "application/pdf"),
    ).toBe("Ringkasan Tugas – Bagian 1.docx".replace(".docx", ".pdf"));
  });

  it("memakai label dan ekstensi kanonik", () => {
    expect(attachmentExtension("image/jpeg")).toBe("jpg");
    expect(attachmentLabel("application/pdf")).toBe("PDF");
    expect(attachmentLabel("tidak/dikenal")).toBe("File tidak dikenal");
  });

  it("membuat Content-Disposition yang tidak bisa disisipi CRLF", () => {
    const header = attachmentContentDisposition('tugas\r\nX-Evil: 1.pdf');
    expect(header).not.toContain("\r");
    expect(header).not.toContain("\n");
    expect(header.startsWith("attachment; filename=")).toBe(true);
  });
});
