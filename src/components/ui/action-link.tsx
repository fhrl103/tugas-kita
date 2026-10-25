"use client";

import Link, { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";
import {
  useEffect,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import { buttonBase } from "./styles";

type ActionLinkProps = Omit<ComponentProps<typeof Link>, "children"> & {
  children: ReactNode;
  icon?: ReactNode;
  pendingLabel?: string;
};

function LinkContent({
  clicked,
  icon,
  pendingLabel,
  children,
}: {
  clicked: boolean;
  icon?: ReactNode;
  pendingLabel: string;
  children: ReactNode;
}) {
  const { pending } = useLinkStatus();
  const busy = clicked || pending;

  return (
    <>
      {busy ? (
        <Loader2
          className="h-4 w-4 animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      ) : (
        icon
      )}
      <span>{busy ? pendingLabel : children}</span>
      {busy ? (
        <span className="sr-only" role="status">
          Sedang membuka halaman.
        </span>
      ) : null}
    </>
  );
}

export function ActionLink({
  href,
  className = "",
  icon,
  pendingLabel = "Membuka...",
  children,
  onClick,
  ...props
}: ActionLinkProps) {
  const [clicked, setClicked] = useState(false);

  useEffect(() => {
    if (!clicked) return;
    const timeout = window.setTimeout(() => setClicked(false), 10_000);
    return () => window.clearTimeout(timeout);
  }, [clicked]);

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented) return;
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    setClicked(true);
  }

  return (
    <Link
      href={href}
      onClick={handleClick}
      aria-busy={clicked || undefined}
      className={`${buttonBase} ${className}`}
      {...props}
    >
      <LinkContent
        clicked={clicked}
        icon={icon}
        pendingLabel={pendingLabel}
      >
        {children}
      </LinkContent>
    </Link>
  );
}
