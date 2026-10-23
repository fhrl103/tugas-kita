export function Logo({ className = "" }: { className?: string }) {
  return (
    <span
      className={`grid h-9 w-9 place-items-center rounded-xl bg-slate-900 text-amber-300 shadow-sm ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-5 w-5"
      >
        <path d="M2 9.5 12 5l10 4.5-10 4.5L2 9.5Z" />
        <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
        <path d="M22 9.5V15" />
      </svg>
    </span>
  );
}
