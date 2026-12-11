"use client";

import { Icon, type IconName } from "./icons";

export type MobileNavKey = "home" | "peta" | "notifikasi" | "profil";

const navigationItems: Array<{
  label: string;
  key: MobileNavKey;
  icon: IconName;
}> = [
  { label: "Beranda", key: "home", icon: "home" },
  { label: "Peta", key: "peta", icon: "map" },
  { label: "Notifikasi", key: "notifikasi", icon: "bell" },
  { label: "Profil", key: "profil", icon: "person" },
];

export function MobileBottomNav({
  active,
  notificationCount = 0,
  onNavigate,
}: {
  active: MobileNavKey;
  notificationCount?: number;
  onNavigate: (key: MobileNavKey) => void;
}) {
  return (
    <nav
      aria-label="Navigasi utama warga"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(66px+env(safe-area-inset-bottom))] items-center justify-around border-t border-[#E5E7EB] bg-white px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {navigationItems.map((item) => {
        const selected = active === item.key;
        return (
          <button
            className={`flex min-w-[64px] flex-col items-center gap-1 text-[11px] ${
              selected
                ? "font-semibold text-[#F5B800]"
                : "font-medium text-[#627188]"
            }`}
            key={item.key}
            onClick={() => onNavigate(item.key)}
            type="button"
          >
            <Icon name={item.icon} size={22} />
            {item.label}
            {item.key === "notifikasi" && notificationCount > 0 && (
              <span className="absolute top-2 ml-7 flex size-4 items-center justify-center rounded-full bg-[#DC2626] text-[9px] font-bold text-white">
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
