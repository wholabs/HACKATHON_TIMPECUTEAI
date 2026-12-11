"use client";

import { Icon, type IconName } from "./icons";

export type AgencyNavKey = "dashboard" | "peringatan" | "logistik" | "analitik";

const navigationItems: Array<{
  label: string;
  key: AgencyNavKey;
  icon: IconName;
}> = [
  { label: "Dashboard", key: "dashboard", icon: "home" },
  { label: "Peringatan", key: "peringatan", icon: "megaphone" },
  { label: "Logistik", key: "logistik", icon: "shield" },
  { label: "Analitik", key: "analitik", icon: "map" },
];

export function AgencyBottomNav({
  active,
  onNavigate,
}: {
  active: AgencyNavKey;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  return (
    <nav
      aria-label="Navigasi utama instansi"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(66px+env(safe-area-inset-bottom))] items-center justify-around border-t border-[#E5E7EB] bg-white px-2 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {navigationItems.map((item) => {
        const selected = active === item.key;
        return (
          <button
            className={`relative flex min-w-[64px] flex-col items-center gap-1 text-[11px] ${
              selected
                ? "font-semibold text-[#F5B800]"
                : "font-medium text-[#627188]"
            }`}
            key={item.key}
            onClick={() => onNavigate(item.key)}
            type="button"
          >
            <span
              className={`flex h-8 items-center justify-center rounded-full px-3 ${
                selected ? "bg-[#FFF3C4] text-[#172033]" : "text-current"
              }`}
            >
              <Icon name={item.icon} size={22} />
            </span>
            <span className={selected ? "text-[#172033]" : ""}>
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
