"use client";

export type AgencyNavKey = "dashboard" | "peringatan" | "logistik" | "analitik";

const navigationItems: Array<{
  label: string;
  key: AgencyNavKey;
  icon: string;
}> = [
  { label: "Dashboard", key: "dashboard", icon: "/kentong/figma-nav-dashboard.svg" },
  { label: "Peringatan", key: "peringatan", icon: "/kentong/figma-nav-alerts.svg" },
  { label: "Logistik", key: "logistik", icon: "/kentong/figma-nav-logistics.svg" },
  { label: "Analitik", key: "analitik", icon: "/kentong/figma-nav-analytics.svg" },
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
            aria-current={selected ? "page" : undefined}
            className={`flex min-w-0 flex-1 flex-col items-center gap-[2px] rounded-[16px] px-2 py-1 text-[11px] ${
              selected
                ? "bg-[#FFF9E8] font-semibold text-[#172033]"
                : "font-medium text-[#627188]"
            }`}
            key={item.key}
            onClick={() => onNavigate(item.key)}
            type="button"
          >
            <span
              aria-hidden="true"
              className="block size-[22px] shrink-0"
              style={{
                backgroundColor: selected ? "#F5B800" : "#627188",
                maskImage: `url("${item.icon}")`,
                maskPosition: "center",
                maskRepeat: "no-repeat",
                maskSize: "contain",
                WebkitMaskImage: `url("${item.icon}")`,
                WebkitMaskPosition: "center",
                WebkitMaskRepeat: "no-repeat",
                WebkitMaskSize: "contain",
              }}
            />
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
 