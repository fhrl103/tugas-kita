import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Clock,
} from "lucide-react";
import type { DeadlineMarker, DeadlineTone } from "@/lib/admin-insights";

const TONE_META: Record<
  DeadlineTone,
  { className: string; Icon: typeof Clock }
> = {
  terlambat: {
    className: "bg-rose-50 text-rose-700 ring-rose-200",
    Icon: AlertTriangle,
  },
  hari_ini: {
    className: "bg-amber-50 text-amber-800 ring-amber-300",
    Icon: Clock,
  },
  besok: {
    className: "bg-sky-50 text-sky-700 ring-sky-200",
    Icon: CalendarClock,
  },
  dua_hari: {
    className: "bg-slate-100 text-slate-700 ring-slate-300",
    Icon: CalendarDays,
  },
};

/**
 * Penanda tenggat. Teksnya selalu ditulis lengkap dan ikonnya berbeda per
 * tingkat, jadi admin tetap bisa membedakan tanpa mengandalkan warna.
 */
export function DeadlineBadge({ marker }: { marker: DeadlineMarker }) {
  const { className, Icon } = TONE_META[marker.tone];

  return (
    <span
      data-testid="deadline-marker"
      data-tone={marker.tone}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${className}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {marker.label}
    </span>
  );
}
