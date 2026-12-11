"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  CitizenFeatureScreen,
  type CitizenFeatureKey,
} from "./citizen-feature-screen";
import { Icon, type IconName } from "./icons";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { MobileShell } from "./mobile-shell";

const menuItems: Array<{ label: string; icon: IconName; tone: string }> = [
  { label: "Peta Bencana", icon: "map", tone: "bg-[#DBEAFE] text-[#2563EB]" },
  { label: "Titik Evakuasi", icon: "walk", tone: "bg-[#DCFCE7] text-[#16A34A]" },
  { label: "Bantuan", icon: "shield", tone: "bg-[#DBEAFE] text-[#2563EB]" },
  { label: "Edukasi", icon: "book", tone: "bg-[#FFF3C4] text-[#172033]" },
  { label: "Laporan", icon: "megaphone", tone: "bg-[#FEE2E2] text-[#DC2626]" },
  { label: "AI Assistant", icon: "message", tone: "bg-[#172033] text-white" },
];

const navigationItems: Array<{ label: string; icon: IconName }> = [
  { label: "Beranda", icon: "home" },
  { label: "Peta", icon: "map" },
  { label: "Notifikasi", icon: "bell" },
  { label: "Profil", icon: "person" },
];

type CitizenSummary = {
  alerts?: Array<{
    id: string;
    title?: string;
    body?: string;
    level?: string;
    activatedAt?: string | null;
  }>;
  latestConfirmation?: {
    status?: "SAFE" | "NEEDS_ASSISTANCE";
    createdAt?: string;
  } | null;
  evacuationPoints?: Array<{
    id: string;
    name: string;
    address: string;
    status: string;
    availableCapacity: number;
  }>;
};

type NotificationItem = {
  id: string;
  status?: "PENDING" | "SENT" | "FAILED" | "READ";
};

type DashboardResponse = {
  data?: Record<string, unknown>;
  message?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatRelativeTime(value?: string | null) {
  if (!value) return "Belum tersedia";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Belum tersedia";

  const minutes = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 60_000),
  );
  if (minutes < 1) return "Baru saja";
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function alertLevelLabel(level?: string) {
  switch (level) {
    case "EVACUATE":
      return "Evakuasi";
    case "WARNING":
      return "Peringatan";
    case "WATCH":
      return "Waspada";
    default:
      return "Informasi";
  }
}

function magmaStatusLabel(value: unknown) {
  if (Array.isArray(value)) {
    const first = value.find(isRecord);
    return magmaStatusLabel(first);
  }
  if (!isRecord(value)) return undefined;
  if (typeof value.status === "string") return value.status;
  if (isRecord(value.data)) return magmaStatusLabel(value.data);
  if (Array.isArray(value.latest)) return magmaStatusLabel(value.latest);
  return undefined;
}

export function HomeScreen({
  name,
  onLogout,
}: {
  name: string;
  onLogout: () => void;
}) {
  const [summary, setSummary] = useState<CitizenSummary>();
  const [notificationCount, setNotificationCount] = useState(0);
  const [dashboardData, setDashboardData] = useState<Record<string, unknown>>();
  const [dashboardMessage, setDashboardMessage] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [activeFeature, setActiveFeature] = useState<CitizenFeatureKey>();

  useEffect(() => {
    let active = true;

    async function loadHomeData() {
      try {
        const [summaryResponse, notificationsResponse, dashboardResponse] =
          await Promise.all([
            fetch("/api/v1/citizen/summary"),
            fetch("/api/v1/notifications"),
            fetch("/api/dashboard", { cache: "no-store" }),
          ]);

        if (!summaryResponse.ok) {
          throw new Error("Ringkasan warga gagal dimuat.");
        }
        if (!notificationsResponse.ok) {
          throw new Error("Notifikasi gagal dimuat.");
        }

        const summaryBody = (await summaryResponse.json()) as CitizenSummary;
        const notificationsBody = (await notificationsResponse.json()) as {
          notifications?: NotificationItem[];
        };
        const dashboardBody =
          (await dashboardResponse.json()) as DashboardResponse;

        if (!active) return;
        setSummary(summaryBody);
        setDashboardData(dashboardBody.data);
        setNotificationCount(
          (notificationsBody.notifications ?? []).filter(
            (notification) => notification.status !== "READ",
          ).length,
        );
        setDashboardMessage(
          dashboardResponse.ok ? undefined : dashboardBody.message,
        );
      } catch (requestError) {
        if (!active) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Data beranda gagal dimuat.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadHomeData();
    return () => {
      active = false;
    };
  }, []);

  if (activeFeature) {
    return (
      <CitizenFeatureScreen
        feature={activeFeature}
        name={name}
        onBack={() => setActiveFeature(undefined)}
        onOpenFeature={setActiveFeature}
        onLogout={onLogout}
      />
    );
  }

  const activeAlert = summary?.alerts?.[0];
  const latestConfirmation = summary?.latestConfirmation;
  const evacuationPoint = summary?.evacuationPoints?.[0];
  const isSafe = latestConfirmation?.status !== "NEEDS_ASSISTANCE";
  const safetyLabel = latestConfirmation
    ? isSafe
      ? "Aman"
      : "Butuh Bantuan"
    : "Belum dikonfirmasi";
  const magmaStatus = magmaStatusLabel(dashboardData?.volcanoStatus);

  function openFeature(feature: CitizenFeatureKey) {
    setActiveFeature(feature);
  }

  return (
    <MobileShell className="bg-[#F8FAFC] pb-[66px] lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:pb-0">
      <aside className="hidden border-r border-[#E5E7EB] bg-white px-5 py-8 lg:flex lg:flex-col">
        <div className="mb-10">
          <span className="text-[18px] font-extrabold tracking-[-0.4px] text-[#172033]">
            KENTONG
          </span>
          <p className="mt-1 text-[11px] font-semibold text-[#627188]">
            Siap • Tanggap • Pulih
          </p>
        </div>
        <nav aria-label="Navigasi desktop" className="flex flex-col gap-2">
          {navigationItems.map((item, index) => (
            <button
              className={`flex h-12 items-center gap-3 rounded-[14px] px-4 text-left text-[13px] ${
                index === 0
                  ? "bg-[#FFF9E8] font-semibold text-[#172033]"
                  : "font-medium text-[#627188]"
              }`}
              key={item.label}
              onClick={() => {
                if (item.label === "Beranda") setActiveFeature(undefined);
                if (item.label === "Peta") openFeature("peta");
                if (item.label === "Notifikasi") openFeature("notifikasi");
                if (item.label === "Profil") openFeature("profil");
              }}
              type="button"
            >
              <Icon name={item.icon} size={20} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto rounded-[18px] bg-[#172033] p-4 text-white">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F5B800]">
            Status wilayah
          </p>
          <p className="mt-2 text-[15px] font-bold">Sleman, DIY</p>
          <p className="mt-1 text-[12px] leading-5 text-white/70">
            Level II • Waspada
          </p>
        </div>
      </aside>

      <div className="min-w-0 lg:flex lg:min-h-0 lg:flex-col">
        <header className="flex h-[72px] items-center justify-between px-4 sm:px-8 lg:h-[82px] lg:border-b lg:border-[#E5E7EB] lg:bg-white lg:px-10">
          <button
            className="flex h-[34px] items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 text-[13px] font-semibold text-[#172033]"
            type="button"
          >
            <Icon name="location" size={18} className="text-[#F5B800]" />
            Sleman, DIY
            <Icon name="chevron-down" size={18} />
          </button>
          <button
            aria-label="Notifikasi"
            className="relative flex size-10 items-center justify-center rounded-full bg-white text-[#172033]"
            onClick={() => openFeature("notifikasi")}
            type="button"
          >
            <Icon name="bell" size={22} />
            {notificationCount > 0 && (
              <span className="absolute right-[-4px] top-[-4px] flex size-4 items-center justify-center rounded-full bg-[#DC2626] text-[10px] font-bold text-white">
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            )}
          </button>
        </header>

        <div className="kentong-scrollbar flex-1 overflow-y-auto px-4 pb-5 sm:px-8 lg:px-10 lg:pb-10">
          {loading && (
            <p className="mb-3 rounded-[12px] bg-[#F1F5F9] px-3 py-2 text-[12px] text-[#627188]">
              Memuat data terbaru...
            </p>
          )}
          {(error || dashboardMessage) && (
            <p
              className="mb-3 rounded-[12px] bg-[#FEE2E2] px-3 py-2 text-[12px] leading-5 text-[#DC2626]"
              role="alert"
            >
              {error ?? dashboardMessage}
            </p>
          )}

          <section>
            <p className="text-[15px] font-semibold text-[#627188]">
              Selamat pagi, {name}
            </p>
            <h1 className="mt-0.5 text-[24px] font-bold tracking-[-0.3px] text-[#172033]">
              Pantauan Wilayah Anda
            </h1>
          </section>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
            <section className="overflow-hidden rounded-[20px] bg-[#172033] text-white shadow-sm">
              <div className="relative h-[164px] lg:h-[220px]">
                <Image
                  alt="Gunung Merapi terpantau aktif"
                  className="object-cover opacity-75"
                  fill
                  sizes="358px"
                  src="/kentong/merapi.png"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#172033] via-[#172033]/70 to-transparent" />
                <div className="absolute inset-0 p-4">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.2px]">
                    <Icon name="warning" size={16} className="text-[#F5B800]" />
                    STATUS PERINGATAN
                  </div>
                  <h2 className="mt-1 text-[28px] font-extrabold tracking-[-0.4px]">
                    {alertLevelLabel(activeAlert?.level)}
                  </h2>
                  <p className="mt-1 max-w-[230px] text-[13px] leading-[18px] text-white/90 lg:max-w-[360px] lg:text-[14px]">
                    {activeAlert?.body ??
                      magmaStatus ??
                      "Belum ada peringatan aktif dari instansi."}
                  </p>
                  <button
                    className="mt-3 flex h-8 items-center gap-2 rounded-full bg-[#F5B800] px-4 text-[12px] font-semibold text-[#172033]"
                    onClick={() => openFeature("peringatan")}
                    type="button"
                  >
                    Lihat Detail
                    <Icon name="arrow-right" size={16} />
                  </button>
                </div>
              </div>
            </section>

            <button
              className="flex h-[74px] w-full items-center gap-3 rounded-[20px] border border-[#E5E7EB] bg-white px-4 text-left lg:h-full lg:min-h-[220px] lg:flex-col lg:items-start lg:justify-center lg:px-6"
              onClick={() => openFeature("keselamatan")}
              type="button"
            >
              <span
                className={`flex size-10 items-center justify-center rounded-full ${
                  isSafe
                    ? "bg-[#DCFCE7] text-[#16A34A]"
                    : "bg-[#FEE2E2] text-[#DC2626]"
                }`}
              >
                <Icon name={isSafe ? "check" : "warning"} size={22} />
              </span>
              <span className="flex-1 lg:flex-none">
                <span className="block text-[12px] text-[#627188]">
                  Status Keselamatan Anda
                </span>
                <span className="block text-[17px] font-bold text-[#172033]">
                  {safetyLabel}
                </span>
                <span className="block text-[11px] text-[#627188]">
                  {formatRelativeTime(latestConfirmation?.createdAt)}
                </span>
              </span>
              <Icon name="chevron-right" size={20} />
            </button>
          </div>

          <section className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-6">
            {menuItems.map((item) => (
              <button
                className="flex min-h-[94px] flex-col items-center justify-center gap-2 rounded-[20px] border border-[#E5E7EB] bg-white px-2 text-center text-[12px] font-semibold text-[#172033]"
                key={item.label}
                onClick={() => {
                  const featureByLabel: Record<string, CitizenFeatureKey> = {
                    "Peta Bencana": "peta",
                    "Titik Evakuasi": "evakuasi",
                    Bantuan: "bantuan",
                    Edukasi: "edukasi",
                    Laporan: "laporan",
                    "AI Assistant": "ai",
                  };
                  openFeature(featureByLabel[item.label]);
                }}
                type="button"
              >
                <span
                  className={`flex size-11 items-center justify-center rounded-[16px] ${item.tone}`}
                >
                  <Icon name={item.icon} size={22} />
                </span>
                {item.label}
              </button>
            ))}
          </section>

          <section className="mt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-[#172033]">
                Informasi Terbaru
              </h2>
              <button
                className="text-[12px] font-semibold text-[#627188]"
                onClick={() => openFeature("peringatan")}
                type="button"
              >
                Lihat semua
              </button>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <article
                className="mt-3 flex gap-3 rounded-[20px] border border-[#E5E7EB] bg-white p-3"
                onClick={() => openFeature("peringatan")}
              >
                <div className="relative size-14 shrink-0 overflow-hidden rounded-[16px]">
                  <Image
                    alt="Gunung Merapi"
                    className="object-cover"
                    fill
                    sizes="56px"
                    src="/kentong/merapi.png"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-semibold leading-5 text-[#172033]">
                    {activeAlert?.title ?? "Belum ada peringatan aktif"}
                  </h3>
                  <p className="mt-1 text-[11px] text-[#627188]">
                    {formatRelativeTime(activeAlert?.activatedAt)}
                  </p>
                </div>
                <Icon name="chevron-right" size={18} />
              </article>

              <article
                className="mt-3 flex gap-3 rounded-[20px] border border-[#E5E7EB] bg-white p-3"
                onClick={() => openFeature("evakuasi")}
              >
                <div className="relative size-14 shrink-0 overflow-hidden rounded-[16px]">
                  <Image
                    alt="Gedung Serbaguna Merapi"
                    className="object-cover"
                    fill
                    sizes="56px"
                    src="/kentong/gedung-serbaguna-merapi.jpeg"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-semibold leading-5 text-[#172033]">
                    {evacuationPoint?.name ?? "Belum ada titik evakuasi"}
                  </h3>
                  <p className="mt-1 text-[11px] text-[#627188]">
                    {evacuationPoint
                      ? `${evacuationPoint.availableCapacity} kapasitas tersedia • ${evacuationPoint.address}`
                      : "Data titik evakuasi belum tersedia"}
                  </p>
                </div>
                <Icon name="chevron-right" size={18} />
              </article>
            </div>
          </section>
        </div>
      </div>

      <MobileBottomNav
        active="home"
        notificationCount={notificationCount}
        onNavigate={(key) => {
          if (key === "home") setActiveFeature(undefined);
          if (key === "peta") openFeature("peta");
          if (key === "notifikasi") openFeature("notifikasi");
          if (key === "profil") openFeature("profil");
        }}
      />
    </MobileShell>
  );
}
