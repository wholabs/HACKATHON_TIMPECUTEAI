"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import { Icon, type IconName } from "./icons";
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

type FeatureKey =
  | "peta"
  | "evakuasi"
  | "bantuan"
  | "edukasi"
  | "laporan"
  | "ai"
  | "notifikasi"
  | "profil"
  | "peringatan"
  | "keselamatan";

type FeatureData = Record<string, unknown>;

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

const featureEndpoints: Partial<Record<FeatureKey, string>> = {
  peta: "/api/v1/hazard-zones",
  evakuasi: "/api/v1/evacuation-points",
  bantuan: "/api/v1/aid-needs",
  edukasi: "/api/v1/education",
  laporan: "/api/v1/reports",
  notifikasi: "/api/v1/notifications",
  profil: "/api/v1/auth/me",
  peringatan: "/api/v1/alerts",
};

const featureTitles: Record<FeatureKey, string> = {
  peta: "Peta Bencana",
  evakuasi: "Titik Evakuasi",
  bantuan: "Bantuan",
  edukasi: "Edukasi Bencana",
  laporan: "Laporan Saya",
  ai: "AI Disaster Assistant",
  notifikasi: "Notifikasi",
  profil: "Profil Warga",
  peringatan: "Peringatan Dini",
  keselamatan: "Konfirmasi Keselamatan",
};

function featureItems(data?: FeatureData) {
  if (!data) return [];

  const array = Object.values(data).find(Array.isArray);
  if (!array) return [];

  return array
    .filter(isRecord)
    .slice(0, 6)
    .map((item) => {
      const title =
        item.title ??
        item.name ??
        item.item ??
        item.email ??
        item.category ??
        "Informasi";
      const detail =
        item.body ??
        item.description ??
        item.address ??
        item.role ??
        item.status ??
        item.content ??
        "";

      return {
        title: String(title),
        detail: String(detail),
      };
    });
}

export function HomeScreen({ name }: { name: string }) {
  const [summary, setSummary] = useState<CitizenSummary>();
  const [notificationCount, setNotificationCount] = useState(0);
  const [dashboardData, setDashboardData] = useState<Record<string, unknown>>();
  const [dashboardMessage, setDashboardMessage] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [activeFeature, setActiveFeature] = useState<FeatureKey>();
  const [featureData, setFeatureData] = useState<FeatureData>();
  const [featureLoading, setFeatureLoading] = useState(false);
  const [featureError, setFeatureError] = useState<string>();
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiConsent, setAiConsent] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<string>();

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

  async function openFeature(feature: FeatureKey) {
    setActiveFeature(feature);
    setFeatureData(undefined);
    setFeatureError(undefined);
    setAiAnswer(undefined);

    const endpoint = featureEndpoints[feature];
    if (!endpoint) return;

    setFeatureLoading(true);
    try {
      const response = await fetch(endpoint);
      const body = (await response.json()) as FeatureData & {
        message?: string;
      };
      if (!response.ok) {
        throw new Error(body.message ?? "Data gagal dimuat.");
      }
      setFeatureData(body);
    } catch (requestError) {
      setFeatureError(
        requestError instanceof Error
          ? requestError.message
          : "Data gagal dimuat.",
      );
    } finally {
      setFeatureLoading(false);
    }
  }

  async function submitSafety(status: "SAFE" | "NEEDS_ASSISTANCE") {
    setFeatureLoading(true);
    setFeatureError(undefined);
    try {
      const response = await fetch("/api/v1/safety-confirmations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = (await response.json()) as {
        confirmation?: {
          status: "SAFE" | "NEEDS_ASSISTANCE";
          createdAt: string;
        };
        message?: string;
      };
      if (!response.ok || !body.confirmation) {
        throw new Error(body.message ?? "Konfirmasi gagal disimpan.");
      }
      setSummary((current) => ({
        ...current,
        latestConfirmation: body.confirmation,
      }));
      setActiveFeature(undefined);
    } catch (requestError) {
      setFeatureError(
        requestError instanceof Error
          ? requestError.message
          : "Konfirmasi gagal disimpan.",
      );
    } finally {
      setFeatureLoading(false);
    }
  }

  async function submitAiQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeatureLoading(true);
    setFeatureError(undefined);
    setAiAnswer(undefined);

    try {
      const response = await fetch("/api/v1/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: aiQuestion,
          externalProcessingConsent: aiConsent,
        }),
      });
      const body = (await response.json()) as {
        answer?: string;
        message?: string;
      };
      if (!response.ok || !body.answer) {
        throw new Error(body.message ?? "AI Assistant gagal menjawab.");
      }
      setAiAnswer(body.answer);
    } catch (requestError) {
      setFeatureError(
        requestError instanceof Error
          ? requestError.message
          : "AI Assistant gagal menjawab.",
      );
    } finally {
      setFeatureLoading(false);
    }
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
                if (item.label === "Peta") void openFeature("peta");
                if (item.label === "Notifikasi")
                  void openFeature("notifikasi");
                if (item.label === "Profil") void openFeature("profil");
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
          onClick={() => void openFeature("notifikasi")}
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
        <section className="overflow-hidden rounded-[20px] bg-[#172033] text-white shadow-[0_1px_1px_rgba(23,32,51,0.08)]">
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
                onClick={() => void openFeature("peringatan")}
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
          onClick={() => void openFeature("keselamatan")}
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
                const featureByLabel: Record<string, FeatureKey> = {
                  "Peta Bencana": "peta",
                  "Titik Evakuasi": "evakuasi",
                  Bantuan: "bantuan",
                  Edukasi: "edukasi",
                  Laporan: "laporan",
                  "AI Assistant": "ai",
                };
                void openFeature(featureByLabel[item.label]);
              }}
              type="button"
            >
              <span className={`flex size-11 items-center justify-center rounded-[16px] ${item.tone}`}>
                <Icon name={item.icon} size={22} />
              </span>
              {item.label}
            </button>
          ))}
        </section>

        <section className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-bold text-[#172033]">Informasi Terbaru</h2>
            <button
              className="text-[12px] font-semibold text-[#627188]"
              onClick={() => void openFeature("peringatan")}
              type="button"
            >
              Lihat semua
            </button>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
          <article
            className="mt-3 flex gap-3 rounded-[20px] border border-[#E5E7EB] bg-white p-3"
            onClick={() => void openFeature("peringatan")}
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
            onClick={() => void openFeature("evakuasi")}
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

      <nav
        aria-label="Navigasi utama warga"
        className="absolute inset-x-0 bottom-0 flex h-[66px] items-center justify-around border-t border-[#E5E7EB] bg-white px-2 lg:hidden"
      >
        {navigationItems.map((item, index) => (
          <button
            className={`flex min-w-[64px] flex-col items-center gap-1 text-[11px] ${
              index === 0 ? "font-semibold text-[#F5B800]" : "font-medium text-[#627188]"
            }`}
            key={item.label}
            onClick={() => {
              if (item.label === "Beranda") setActiveFeature(undefined);
              if (item.label === "Peta") void openFeature("peta");
              if (item.label === "Notifikasi")
                void openFeature("notifikasi");
              if (item.label === "Profil") void openFeature("profil");
            }}
            type="button"
          >
            <Icon name={item.icon} size={22} />
            {item.label}
            {item.label === "Notifikasi" && notificationCount > 0 && (
              <span className="absolute top-2 ml-7 flex size-4 items-center justify-center rounded-full bg-[#DC2626] text-[9px] font-bold text-white">
                {notificationCount > 9 ? "9+" : notificationCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {activeFeature && (
        <div
          className="absolute inset-0 z-20 flex items-end bg-[#172033]/45 p-4 backdrop-blur-[2px] lg:items-center lg:justify-end lg:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={featureTitles[activeFeature]}
        >
          <section className="max-h-[78%] w-full overflow-y-auto rounded-[24px] bg-white p-5 shadow-2xl lg:max-w-[520px]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#F5B800]">
                  KENTONG
                </p>
                <h2 className="mt-1 text-[20px] font-bold text-[#172033]">
                  {featureTitles[activeFeature]}
                </h2>
              </div>
              <button
                aria-label="Tutup"
                className="flex size-9 items-center justify-center rounded-full bg-[#F1F5F9] text-[#172033]"
                onClick={() => setActiveFeature(undefined)}
                type="button"
              >
                ×
              </button>
            </div>

            {featureLoading && (
              <p className="mt-5 text-[13px] text-[#627188]">Memuat data...</p>
            )}
            {featureError && (
              <p
                className="mt-5 rounded-[12px] bg-[#FEE2E2] px-3 py-2 text-[13px] leading-5 text-[#DC2626]"
                role="alert"
              >
                {featureError}
              </p>
            )}

            {activeFeature === "keselamatan" && !featureLoading && (
              <div className="mt-5 grid gap-3">
                <button
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-[16px] bg-[#DCFCE7] text-[14px] font-semibold text-[#166534]"
                  onClick={() => void submitSafety("SAFE")}
                  type="button"
                >
                  <Icon name="check" size={20} />
                  Saya Aman
                </button>
                <button
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-[16px] bg-[#FEE2E2] text-[14px] font-semibold text-[#DC2626]"
                  onClick={() => void submitSafety("NEEDS_ASSISTANCE")}
                  type="button"
                >
                  <Icon name="warning" size={20} />
                  Butuh Bantuan
                </button>
              </div>
            )}

            {activeFeature === "ai" && !featureLoading && (
              <form className="mt-5 space-y-3" onSubmit={submitAiQuestion}>
                <textarea
                  className="min-h-[96px] w-full resize-none rounded-[16px] border border-[#E5E7EB] p-3 text-[14px] outline-none focus:border-[#F5B800]"
                  onChange={(event) => setAiQuestion(event.target.value)}
                  placeholder="Tanyakan tentang kesiapsiagaan atau evakuasi..."
                  required
                  value={aiQuestion}
                />
                <label className="flex gap-2 text-[12px] leading-5 text-[#627188]">
                  <input
                    checked={aiConsent}
                    onChange={(event) => setAiConsent(event.target.checked)}
                    required
                    type="checkbox"
                  />
                  Saya setuju pertanyaan diproses oleh provider AI eksternal.
                </label>
                <button
                  className="h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
                  disabled={!aiConsent || aiQuestion.trim().length < 5}
                  type="submit"
                >
                  Kirim Pertanyaan
                </button>
                {aiAnswer && (
                  <p className="rounded-[16px] bg-[#F8FAFC] p-3 text-[13px] leading-6 text-[#1F2937]">
                    {aiAnswer}
                  </p>
                )}
              </form>
            )}

            {!featureLoading &&
              !featureError &&
              activeFeature !== "keselamatan" &&
              activeFeature !== "ai" && (
                <div className="mt-5 space-y-3">
                  {featureItems(featureData).length > 0 ? (
                    featureItems(featureData).map((item, index) => (
                      <article
                        className="rounded-[16px] border border-[#E5E7EB] p-4"
                        key={`${item.title}-${index}`}
                      >
                        <h3 className="text-[14px] font-semibold text-[#172033]">
                          {item.title}
                        </h3>
                        {item.detail && (
                          <p className="mt-1 text-[12px] leading-5 text-[#627188]">
                            {item.detail}
                          </p>
                        )}
                      </article>
                    ))
                  ) : (
                    <p className="text-[13px] leading-6 text-[#627188]">
                      Belum ada data untuk fitur ini.
                    </p>
                  )}
                </div>
              )}
          </section>
        </div>
      )}
    </MobileShell>
  );
}
