export const pressable =
  "transition duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100";

export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 focus-visible:ring-offset-2";

export const buttonBase = `inline-flex items-center justify-center gap-2 ${pressable} ${focusRing} disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100`;
