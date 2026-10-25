import type { PackageId } from "@/lib/types";

export interface LandingPreview {
  src: string;
  alt: string;
  label: string;
  width: number;
  height: number;
}

export interface LandingExample {
  id: "makalah" | "ppt";
  kind: "Makalah" | "Slide PPT";
  title: string;
  description: string;
  previews: LandingPreview[];
}

export const LANDING_EXAMPLES: LandingExample[] = [
  {
    id: "makalah",
    kind: "Makalah",
    title: "Asas Budaya dalam Desain Pembelajaran Bahasa Arab",
    description:
      "Contoh halaman isi dengan hierarki bab, subjudul, dan paragraf yang rapi.",
    previews: [
      {
        src: "/contoh/makalah-isi.webp",
        alt: "Contoh halaman isi makalah dengan watermark CONTOH",
        label: "Halaman isi",
        width: 1000,
        height: 1413,
      },
      {
        src: "/contoh/makalah-sampul.webp",
        alt: "Contoh sampul makalah dengan watermark CONTOH",
        label: "Sampul",
        width: 1000,
        height: 1413,
      },
    ],
  },
  {
    id: "ppt",
    kind: "Slide PPT",
    title: "Asas Budaya dalam Desain Pembelajaran Bahasa Arab",
    description:
      "Contoh slide isi dengan struktur poin, kartu, dan warna yang konsisten.",
    previews: [
      {
        src: "/contoh/ppt-isi.webp",
        alt: "Contoh slide isi presentasi dengan watermark CONTOH",
        label: "Slide isi",
        width: 1280,
        height: 720,
      },
      {
        src: "/contoh/ppt-judul.webp",
        alt: "Contoh slide judul presentasi dengan watermark CONTOH",
        label: "Slide judul",
        width: 1280,
        height: 720,
      },
    ],
  },
];

export interface LandingTestimonial {
  quote: string;
  name: string;
  context: string;
  packageId?: PackageId;
}

/**
 * Sengaja kosong untuk produksi.
 *
 * Jangan tambahkan testimoni contoh atau fiktif. Isi hanya dengan testimoni
 * asli yang sudah mendapat izin dari pemberi kutipan. Selama array ini kosong,
 * section testimoni tidak dirender sama sekali.
 */
export const LANDING_TESTIMONIALS: LandingTestimonial[] = [];
