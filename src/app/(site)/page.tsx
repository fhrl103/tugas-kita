import {
  ArrowRight,
  BadgeCheck,
  Check,
  ClipboardList,
  FileText,
  GraduationCap,
  Layers,
  MessageCircle,
  PenLine,
  Quote,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Suspense } from "react";
import { PackageCard } from "@/components/package-card";
import { ActionLink } from "@/components/ui/action-link";
import { focusRing, pressable } from "@/components/ui/styles";
import {
  activePromo,
  formatRupiah,
  getPackage,
  lowestPackagePrice,
  PACKAGES,
  REVISION_ADDON_PRICE,
} from "@/lib/packages";
import {
  computePricing,
  PAGE_FEE_STEP,
  PAGE_LIMITS,
  RUSH_FEE_RATE,
  RUSH_WINDOW_DAYS,
} from "@/lib/pricing";
import { CompletedCount } from "./_components/completed-count";
import { ExampleGallery } from "./_components/example-gallery";
import {
  LANDING_EXAMPLES,
  LANDING_TESTIMONIALS,
} from "./_lib/landing-content";

const steps = [
  {
    icon: ClipboardList,
    title: "Pesan & pilih paket",
    description:
      "Isi judul, tenggat, dan paket. Data lain bisa menyusul lewat WhatsApp.",
  },
  {
    icon: PenLine,
    title: "Kami susun",
    description:
      "Kerangka, isi, dan format dikerjakan sesuai arahan dosen dan sumber yang ada.",
  },
  {
    icon: Search,
    title: "Periksa sumber",
    description:
      "Referensi dicek manual. Kutipan dan sitasi dirapikan supaya bisa diperiksa.",
  },
  {
    icon: Layers,
    title: "Draf setengah jadi",
    description:
      "Kami kirim draf setengah (placeholder) sebagai bukti progres sebelum pembayaran.",
  },
  {
    icon: Wallet,
    title: "Pembayaran manual",
    description:
      "Transfer sesuai nominal paket, kirim bukti. Tidak perlu bayar di awal.",
  },
  {
    icon: BadgeCheck,
    title: "File final & revisi",
    description:
      "File utuh dikirim, lalu revisi berjalan sesuai kuota paket (1–4×).",
  },
];

/**
 * Teks promo diturunkan dari konfigurasi paket supaya tidak ada angka yang
 * tertinggal saat harga atau promo diubah. Kalau promo Hemat dimatikan di
 * `packages.ts`, pertanyaan FAQ-nya ikut hilang.
 */
const HEMAT = getPackage("hemat");
const HEMAT_PROMO = HEMAT ? activePromo(HEMAT) : null;
const HEMAT_PACKAGE_NAME = HEMAT?.name ?? "Makalah Hemat";
const HEMAT_PROMO_ANSWER = HEMAT && HEMAT_PROMO
  ? `Itu ${HEMAT_PROMO.label.toLowerCase()} yang sedang berlaku. Harga yang ditagih tetap ${formatRupiah(HEMAT.price)}; ${formatRupiah(HEMAT_PROMO.compareAtPrice)} hanya pembanding. Promo bisa dihentikan kapan saja, dan pesanan yang sudah dibuat tidak berubah harganya.`
  : null;

const faqs = [
  {
    question: "Apakah saya harus bayar di awal?",
    answer:
      "Tidak. Pembayaran dilakukan setelah draf setengah jadi dikirim. Kamu bisa melihat progres dan struktur pekerjaan lebih dulu, lalu menyelesaikan pembayaran untuk menerima file utuh.",
  },
  {
    question: "Bagaimana cara membayarnya?",
    answer:
      "Transfer manual ke rekening yang tercantum di halaman pesanan, lalu kirim bukti transfer lewat WhatsApp. Operator akan mengonfirmasi pembayaran dan melanjutkan ke file final.",
  },
  {
    question: "Berapa kali saya bisa revisi?",
    answer:
      `Makalah Hemat dan Standar mendapat 1× revisi, Makalah Plus 4× revisi, dan PPT 1× revisi. Kalau butuh tambahan, tersedia add-on revisi ${formatRupiah(REVISION_ADDON_PRICE)} per revisi.`,
  },
  {
    question: "Ada biaya tambahan selain harga paket?",
    answer: `Ada dua, dan keduanya terlihat di form sebelum kamu kirim. Pertama, biaya halaman: sampai ${PAGE_LIMITS.freeUntil} halaman tanpa biaya tambahan, lalu naik bertahap +${formatRupiah(PAGE_FEE_STEP)} mulai ${PAGE_LIMITS.freeUntil + 1} halaman (paket PPT tidak kena biaya halaman). Kedua, biaya kilat ${Math.round(RUSH_FEE_RATE * 100)}% dari harga paket kalau tenggatmu ${RUSH_WINDOW_DAYS} hari atau kurang. Nominal final dihitung server dan tersimpan bersama pesanan, jadi tidak berubah setelahnya.`,
  },
  {
    question: `Kenapa harga ${HEMAT_PACKAGE_NAME} lebih murah dari harga biasanya?`,
    answer: HEMAT_PROMO_ANSWER,
  },
  {
    question: "Apakah file sumber ikut diberikan?",
    answer:
      "Pada Makalah Plus, kamu mendapat bundle file sumber rujukan. Untuk paket lain, daftar referensi dan sitasi tetap disertakan di dalam dokumen.",
  },
  {
    question: "Apakah ini termasuk bantuan mengerjakan tugas?",
    answer:
      "Layanan ini berupa pendampingan penyusunan, pemeriksaan sumber, penyuntingan, dan perapian dokumen. Gunakan hasilnya secara bertanggung jawab dan sesuai ketentuan kampus masing-masing.",
  },
].filter((faq): faq is { question: string; answer: string } => faq.answer !== null);

// Badge popularitas di data paket tidak punya dasar data, jadi tidak ditampilkan
// di landing. Data paket asli tetap dipakai oleh halaman lain.
const LANDING_PACKAGES = PACKAGES.map((pkg) => ({ ...pkg, badge: undefined }));

/**
 * Kartu ilustrasi di hero memakai perhitungan harga yang sama seperti form,
 * jadi angkanya tidak bisa menyimpang saat harga paket berubah.
 */
const HERO_EXAMPLE_PAGES = 12;
const HERO_EXAMPLE_TOTAL = (() => {
  const pkg = getPackage("standar");
  if (!pkg) return 0;
  const result = computePricing(
    { package_id: pkg.id, pages: HERO_EXAMPLE_PAGES, deadline: "2099-01-01" },
    "2098-12-01",
  );
  return result.ok ? result.pricing.total : pkg.price;
})();

function PaymentNote({
  testId,
  className = "",
}: {
  testId: string;
  className?: string;
}) {
  return (
    <div
      data-testid={testId}
      className={`flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-950 ${className}`}
    >
      <Wallet
        className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
        aria-hidden="true"
      />
      <p className="leading-relaxed">
        <strong className="font-bold">Tanpa bayar di awal.</strong> Bayar
        setelah draf setengah jadi dikirim.
      </p>
    </div>
  );
}

function TestimonialsSection() {
  if (LANDING_TESTIMONIALS.length === 0) return null;

  return (
    <section
      id="testimoni"
      className="scroll-mt-20 border-y border-slate-900/10 bg-white/60 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-5">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-600">
            Testimoni
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Cerita dari yang sudah memesan
          </h2>
          <p className="mt-3 text-slate-600">
            Kutipan di bawah hanya ditampilkan setelah ada testimoni asli dan
            izin dari pemberinya.
          </p>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {LANDING_TESTIMONIALS.map((testimonial) => {
            const packageName = testimonial.packageId
              ? getPackage(testimonial.packageId)?.name
              : undefined;

            return (
              <figure
                key={`${testimonial.name}-${testimonial.quote}`}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <Quote
                  className="h-5 w-5 text-amber-500"
                  aria-hidden="true"
                />
                <blockquote className="mt-4 text-sm leading-relaxed text-slate-700">
                  “{testimonial.quote}”
                </blockquote>
                <figcaption className="mt-5 border-t border-slate-100 pt-4">
                  <p className="text-sm font-bold text-slate-900">
                    {testimonial.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {testimonial.context}
                    {packageName ? ` · ${packageName}` : ""}
                  </p>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amber-200/50 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-40 h-72 w-72 rounded-full bg-sky-200/40 blur-3xl"
        />

        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 py-16 sm:py-24 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Teman akademikmu
            </span>

            <h1 className="mt-6 text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Tugas kuliah lebih ringan,{" "}
              <span className="relative whitespace-nowrap">
                <span className="relative z-10">prestasi lebih dekat.</span>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-1.5 z-0 h-3 rounded-sm bg-amber-300/70"
                />
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Makalah, PPT, dan pendampingan tugas kuliah yang dikerjakan rapi,
              terstruktur, dan sesuai arahan dosen. Mulai dari{" "}
              {formatRupiah(lowestPackagePrice())}, bayar setelah draf setengah
              jadi dikirim.
            </p>

            <PaymentNote
              testId="payment-note-hero"
              className="mt-6 max-w-xl"
            />

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ActionLink
                href="/pesan"
                pendingLabel="Membuka..."
                icon={
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                }
                className="group rounded-xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
              >
                Pesan sekarang
              </ActionLink>
              <a
                href="#paket"
                className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-50 ${pressable} ${focusRing}`}
              >
                Lihat paket
              </a>
            </div>

            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-600">
              {[
                "Draf setengah jadi dulu",
                "Bayar setelah progres",
                "Revisi sesuai paket",
              ].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  {item}
                </li>
              ))}
            </ul>

            <Suspense fallback={null}>
              <CompletedCount />
            </Suspense>
          </div>

          {/* Mock progress card */}
          <div className="relative mx-auto w-full max-w-md">
            <div
              aria-hidden="true"
              className="absolute -inset-4 rounded-3xl bg-amber-200/40 blur-2xl"
            />
            <div className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  Ilustrasi alur pesanan
                </span>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                  Setengah jadi
                </span>
              </div>

              <h3 className="mt-3 text-sm font-bold leading-snug text-slate-900">
                Pengaruh media sosial terhadap minat belajar mahasiswa
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Makalah Standar · 12 halaman · termasuk PPT
              </p>

              <div className="mt-4 space-y-2.5">
                {[
                  { label: "Pesanan diterima", done: true },
                  { label: "Penyusunan & cek sumber", done: true },
                  { label: "Draf setengah dikirim", done: true },
                  { label: "Menunggu pembayaran", done: false },
                  { label: "File final & revisi", done: false },
                ].map((step) => (
                  <div key={step.label} className="flex items-center gap-2.5">
                    <span
                      className={`grid h-5 w-5 place-items-center rounded-full ${
                        step.done
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      {step.done ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      )}
                    </span>
                    <span
                      className={`text-xs ${
                        step.done
                          ? "font-medium text-slate-700"
                          : "text-slate-400"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-xl bg-slate-50 px-3.5 py-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Total pembayaran</span>
                  <span className="text-sm font-bold text-slate-900">
                    {formatRupiah(HERO_EXAMPLE_TOTAL)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Dibayar setelah draf setengah jadi dikirim.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust strip */}
      <section className="border-y border-slate-900/10 bg-white/60">
        <div className="mx-auto grid max-w-6xl gap-4 px-5 py-6 text-sm text-slate-600 sm:grid-cols-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Sumber dicek manual, bukan asal tempel
          </div>
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 text-sky-600" />
            Format rapi: DOCX, PDF, dan PPTX
          </div>
          <div className="flex items-center gap-2.5">
            <MessageCircle className="h-4 w-4 text-amber-600" />
            Komunikasi langsung lewat WhatsApp
          </div>
        </div>
      </section>

      {/* Packages */}
      <section id="paket" className="scroll-mt-20 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-600">
              Paket layanan
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Pilih yang sesuai kebutuhanmu
            </h2>
            <p className="mt-3 text-slate-600">
              Semua paket dikerjakan dengan proses yang sama: susun, periksa
              sumber, kirim draf setengah jadi, lalu finalisasi setelah
              pembayaran.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {LANDING_PACKAGES.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <p>
              Butuh revisi tambahan?{" "}
              <strong className="font-semibold text-slate-900">
                +{formatRupiah(REVISION_ADDON_PRICE)} per revisi
              </strong>{" "}
              — bisa ditambahkan kapan saja setelah pesanan dibuat.
            </p>
            <p className="text-slate-500">
              Harga masih dalam tahap uji coba dan dapat berubah; harga yang
              ditagih adalah harga saat pesanan dibuat.
            </p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section
        id="cara-kerja"
        className="scroll-mt-20 border-y border-slate-900/10 bg-white/60 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-600">
              Cara kerja
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Transparan dari awal sampai final
            </h2>
            <p className="mt-3 text-slate-600">
              Kamu melihat progres sebelum membayar. Tidak ada kejutan di
              tengah jalan.
            </p>
          </div>

          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-900 text-amber-300">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-xs font-bold text-slate-300">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="mt-4 text-sm font-bold text-slate-900">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {step.description}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Examples */}
      <section id="contoh-hasil" className="scroll-mt-20 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-600">
              Contoh hasil
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Contoh Hasil
            </h2>
            <p className="mt-3 text-slate-600">
              Contoh makalah dan slide PPT di bawah dibuat sendiri untuk
              memperlihatkan format, tata letak, dan kerapian. Bukan hasil
              pesanan tertentu.
            </p>
          </div>

          <div className="mt-10">
            <ExampleGallery examples={LANDING_EXAMPLES} />
          </div>

          <div className="mx-auto mt-6 max-w-3xl rounded-xl border border-slate-200 bg-white px-4 py-3 text-center text-xs leading-relaxed text-slate-500">
            <p className="text-pretty">
              Contoh format dan kualitas, bukan hasil pesanan tertentu. Semua
              contoh diberi watermark CONTOH. Klik gambar untuk melihat lebih
              besar. Preview hanya menampilkan sebagian halaman/slide; dokumen
              lengkap tidak disediakan.
            </p>
          </div>
        </div>
      </section>

      <TestimonialsSection />

      {/* Trust section */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-2 lg:items-center">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-amber-600">
              Kenapa TugasKita
            </span>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Dibuat untuk kamu yang butuh kepastian
            </h2>
            <p className="mt-3 text-slate-600">
              Agency baru bukan berarti prosesnya abu-abu. Justru karena baru,
              semuanya kami buat jelas dan bisa diperiksa.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {[
                {
                  icon: Wallet,
                  title: "Bayar belakangan",
                  text: "Pembayaran setelah draf setengah jadi dikirim, bukan di awal.",
                },
                {
                  icon: Search,
                  title: "Sumber bisa diperiksa",
                  text: "Referensi dicantumkan dan dicek manual, bukan karangan.",
                },
                {
                  icon: FileText,
                  title: "Format siap kumpul",
                  text: "Sampul, heading, margin, daftar isi, dan daftar pustaka rapi.",
                },
                {
                  icon: GraduationCap,
                  title: "Paham kebutuhan kampus",
                  text: "Dikerjakan mengikuti arahan dosen dan ketentuan tugas.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <Icon className="h-5 w-5 text-slate-900" />
                    <h3 className="mt-3 text-sm font-bold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-900 p-8 text-white shadow-xl">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-300">
              Alur pembayaran
            </span>
            <h3 className="mt-2 text-2xl font-extrabold tracking-tight">
              Setengah jadi dulu, bayar kemudian
            </h3>
            <ol className="mt-6 space-y-4">
              {[
                "Kami kirim draf setengah jadi dengan bagian yang masih placeholder.",
                "Kamu cek struktur dan arahnya.",
                "Selesaikan pembayaran manual dan kirim bukti transfer.",
                "Kami kirim file utuh, lalu revisi sesuai kuota paket.",
              ].map((item, index) => (
                <li key={item} className="flex gap-3 text-sm text-slate-300">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold text-amber-300">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ol>
            <div className="mt-7 rounded-xl bg-white/5 px-4 py-3 text-xs leading-relaxed text-slate-300 ring-1 ring-inset ring-white/10">
              Draf setengah jadi tidak mengurangi kuota revisi. Revisi tetap
              utuh untuk file final.
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section
        id="faq"
        className="scroll-mt-20 border-t border-slate-900/10 bg-white/60 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-3xl px-5">
          <span className="text-xs font-bold uppercase tracking-widest text-amber-600">
            FAQ
          </span>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Pertanyaan yang sering muncul
          </h2>

          <div className="mt-8 space-y-3">
            {faqs.map((faq) => (
              <details
                key={faq.question}
                className="group rounded-xl border border-slate-200 bg-white px-5 py-4 open:shadow-sm"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-900">
                  {faq.question}
                  <span className="text-slate-400 transition group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="rounded-2xl bg-amber-300 px-6 py-10 text-center sm:px-10">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Siap mulai? Pesan dalam satu menit.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-800">
              Cukup isi judul dan tenggat. Sisanya bisa kita diskusikan lewat
              WhatsApp.
            </p>
            <ActionLink
              href="/pesan"
              pendingLabel="Membuka..."
              icon={
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              }
              className="group mt-6 rounded-xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              Pesan sekarang
            </ActionLink>
          </div>
        </div>
      </section>
    </>
  );
}
