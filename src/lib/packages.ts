import type { PackageId } from "./types";

export interface ServicePackage {
  id: PackageId;
  name: string;
  tagline: string;
  price: number;
  revisions: number;
  highlight?: boolean;
  badge?: string;
  forWhom: string;
  features: string[];
}

export const PACKAGES: ServicePackage[] = [
  {
    id: "hemat",
    name: "Makalah Hemat",
    tagline: "Pilihan masuk untuk tugas yang simpel.",
    price: 30000,
    revisions: 1,
    forWhom: "Tugas rutin, topik sederhana, tenggat masih longgar.",
    features: [
      "Makalah 10–15 halaman",
      "Pendampingan terarah dengan kerangka baku",
      "Topik sederhana",
      "Format rapi (DOCX/PDF)",
      "Referensi & sitasi",
      "1× revisi",
    ],
  },
  {
    id: "standar",
    name: "Makalah Standar",
    tagline: "Makalah rapi plus PPT presentasi.",
    price: 50000,
    revisions: 1,
    highlight: true,
    badge: "Paling dipilih",
    forWhom: "Butuh makalah sekaligus slide untuk presentasi kelas.",
    features: [
      "Makalah 10–15 halaman",
      "Bundle PPT 10–15 slide",
      "Pemeriksaan sumber",
      "Format rapi (DOCX/PDF + PPTX)",
      "Referensi & sitasi",
      "1× revisi",
    ],
  },
  {
    id: "plus",
    name: "Makalah Plus",
    tagline: "Penyuntingan menyeluruh dan sumber lengkap.",
    price: 75000,
    revisions: 4,
    forWhom: "Tugas penting, butuh penyuntingan detail dan file sumber.",
    features: [
      "Makalah 10–15 halaman",
      "Penyuntingan menyeluruh",
      "Bundle file sumber rujukan",
      "Format rapi (DOCX/PDF)",
      "Referensi & sitasi",
      "4× revisi",
    ],
  },
  {
    id: "ppt",
    name: "PPT dari Makalah",
    tagline: "Slide presentasi dari makalah yang sudah ada.",
    price: 30000,
    revisions: 1,
    forWhom: "Sudah punya makalah, tinggal butuh slide presentasi.",
    features: [
      "10–15 slide",
      "Desain menarik & simpel",
      "Ringkasan materi",
      "File editable (opsional)",
      "1× revisi",
    ],
  },
];

export const MAKALAH_PACKAGES = PACKAGES.filter((p) => p.id !== "ppt");

export function getPackage(id: string): ServicePackage | undefined {
  return PACKAGES.find((p) => p.id === id);
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}
