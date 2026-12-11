"use client";

import { Icon, type IconName } from "./icons";

export type MobileNavKey =
  | "home"
  | "peta"
  | "evakuasi"
  | "bantuan"
  | "profil";

const navigationItems: Array<{
  label: string;
  key: MobileNavKey;
  icon: IconName;
}> = [
  { label: "Beranda", key: "home", icon: "home" },
  { label: "Peta", key: "peta", icon: "map" },
  { label: "Evakuasi", key: "evakuasi", icon: "walk" },
  { label: "Bantuan", key: "bantuan", icon: "shield" },
  { label: "Profil", key: "profil", icon: "person" },
];

export function MobileBottomNav({
  active,
  onNavigate,
}: {
  active: MobileNavKey;
  onNavigate: (key: MobileNavKey) => void;
}) {
  return (
    <nav
      aria-label="Navigasi utama warga"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(76px+env(safe-area-inset-bottom))] items-center justify-around border-t border-[#E8EDF3] bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(20,36,59,0.06)] backdrop-blur-md md:hidden"
    >
      {navigationItems.map((item) => {
        const selected = active === item.key;
        return (
          <button
            aria-current={selected ? "page" : undefined}
            className={`relative mx-0.5 flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 text-[10px] transition ${
              selected
                ? "bg-[#FFC928] font-semibold text-[#14243B]"
                : "font-medium text-[#64748B] hover:bg-[#F5F7FA]"
            }`}
            key={item.key}
            onClick={() => onNavigate(item.key)}
            type="button"
          >
            <span
              className={`flex h-7 min-w-10 items-center justify-center rounded-full px-2 ${
                selected ? "text-[#14243B]" : "text-current"
              }`}
            >
              <Icon name={item.icon} size={20} />
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
