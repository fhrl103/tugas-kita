"use client";

import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { buttonBase } from "./styles";

type SubmitButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: ReactNode;
  pendingLabel?: string;
};

export function SubmitButton({
  children,
  icon,
  pendingLabel,
  className = "",
  disabled,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button
      {...props}
      type="submit"
      disabled={pending || disabled}
      aria-busy={pending || undefined}
      data-pending={pending ? "true" : undefined}
      className={`${buttonBase} ${className}`}
    >
      {pending ? (
        <Loader2
          className="h-4 w-4 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      ) : (
        icon
      )}
      <span>{pending ? (pendingLabel ?? children) : children}</span>
      {pending ? (
        <span className="sr-only" role="status">
          Sedang memproses.
        </span>
      ) : null}
    </button>
  );
}
