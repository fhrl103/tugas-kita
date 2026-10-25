import type { PackageId } from "@/lib/types";

export interface LandingExample {
  id: "makalah" | "ppt";
  kind: "Makalah" | "Slide PPT";
  title: string;
  description: string;
  image: string;
  alt: string;
  width: number;
  height: number;
}

export const LANDING_EXAMPLES: LandingExample[] = [
  {
    id: "makalah",
    kind: "Makalah",
    title: "Literasi Digital dalam Pembelajaran Mahasiswa",
    description:
      "Contoh halaman isi dengan hierarki heading, paragraf, dan ruang sitasi.",
    image: "/contoh/makalah-contoh.svg",
    alt: "Contoh halaman makalah dengan watermark CONTOH",
    width: 800,
    height: 1130,
  },
  {
    id: "ppt",
    kind: "Slide PPT",
    title: "Strategi Belajar Efektif di Perguruan Tinggi",
    description:
      "Contoh slide dengan judul, poin ringkas, dan tata letak yang mudah dibaca.",
    image: "/contoh/ppt-contoh.svg",
    alt: "Contoh slide presentasi dengan watermark CONTOH",
    width: 1280,
    height: 720,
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
