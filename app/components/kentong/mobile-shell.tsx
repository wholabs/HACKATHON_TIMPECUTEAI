import type { ReactNode } from "react";

export function MobileShell({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      className={`kentong-phone relative flex flex-col overflow-hidden ${className}`}
    >
      {children}
    </main>
  );
}
