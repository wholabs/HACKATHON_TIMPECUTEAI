"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import {
  CitizenFeatureScreen,
  type CitizenFeatureKey,
} from "./citizen-feature-screen";
import { Icon, type IconName } from "./icons";
import { MobileBottomNav } from "./mobile-bottom-nav";
import { MobileShell } from "./mobile-shell";
import { KentongMark } from "./brand";

const menuItems: Array<{
  label: string;
  icon: IconName;
  tone: string;
  feature: CitizenFeatureKey;
}> = [
  {
    label: "Peta Bencana",
    icon: "map",
    tone: "bg-[#EAF1FF] text-[#3979D9]",
    feature: "peta",
  },
  {
    label: "Evakuasi",
    icon: "walk",
    tone: "bg-[#E7F7EF] text-[#168658]",
    feature: "evakuasi",
  },
  {
    label: "Bantuan",
    icon: "shield",
    tone: "bg-[#FFF3D6] text-[#A36A00]",
    feature: "bantuan",
  },
  {
    label: "Edukasi",
    icon: "book",
    tone: "bg-[#FFF3D6] text-[#A36A00]",
    feature: "edukasi",
  },
];

const desktopMenuItems = [
  ...menuItems,
  {
    label: "Laporan",
    icon: "megaphone" as const,
    tone: "bg-[#FDECEC] text-[#C93636]",
    feature: "laporan" as const,
  },
  {
    label: "AI Assistant",
    icon: "bot" as const,
    tone: "bg-[#EAF1FF] text-[#315EA8]",
    feature: "ai" as const,
  },
];

const navigationItems: Array<{
  label: string;
  icon: IconName;
  key: "home" | "peta" | "evakuasi" | "bantuan" | "notifikasi" | "profil";
}> = [
  { label: "Beranda", icon: "home", key: "home" },
  { label: "Peta", icon: "map", key: "peta" },
  { label: "Evakuasi", icon: "walk", key: "evakuasi" },
  { label: "Bantuan", icon: "shield", key: "bantuan" },
  { label: "Notifikasi", icon: "bell", key: "notifikasi" },
  { label: "Profil", icon: "person", key: "profil" },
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
  lastSyncedAt?: string | null;
  stale?: boolean;
  syncStatus?: "SUCCESS" | "PARTIAL" | "FAILED" | "RUNNING" | "NOT_SYNCED";
};

type VolcanoMonitoring = {
  code: string;
  name: string;
  location: string | null;
  elevation: number | null;
  level: number | null;
  activityStatus: string | null;
  observation: string | null;
  seismicSummary: string | null;
  reportDate: string | null;
  reportTime: string | null;
  reportTimeZone: string | null;
  statusHistory: string | null;
};

type HazardZoneItem = {
  id: string;
  name: string;
  status: string;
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

function greetingForCurrentTime() {
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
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
      return "Belum tersedia";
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

function formatReportDate(value?: string | null) {
  if (!value) return "Tanggal laporan tidak tersedia";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "Tanggal laporan tidak tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function activityLevelLabel(level?: number | null) {
  switch (level) {
    case 4:
      return "Level IV · Awas";
    case 3:
      return "Level III · Siaga";
    case 2:
      return "Level II · Waspada";
    case 1:
      return "Level I · Normal";
    default:
      return "Status belum tersedia";
  }
}

export function HomeScreen({
  name,
  districtCode,
  onLogout,
}: {
  name: string;
  districtCode?: string | null;
  onLogout: () => void;
}) {
  const [summary, setSummary] = useState<CitizenSummary>();
  const [notificationCount, setNotificationCount] = useState(0);
  const [volcanoMonitoring, setVolcanoMonitoring] =
    useState<VolcanoMonitoring[]>();
  const [monitoringError, setMonitoringError] = useState<string>();
  const [hazardZones, setHazardZones] = useState<HazardZoneItem[]>();
  const [hazardZonesError, setHazardZonesError] = useState<string>();
  const [dashboardData, setDashboardData] = useState<Record<string, unknown>>();
  const [dashboardMessage, setDashboardMessage] = useState<string>();
  const [dashboardStale, setDashboardStale] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>();
  const [dashboardSyncStatus, setDashboardSyncStatus] =
    useState<DashboardResponse["syncStatus"]>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [activeFeature, setActiveFeature] = useState<CitizenFeatureKey>();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string>();
  const [selectedDistrictCode, setSelectedDistrictCode] = useState(
    districtCode ?? "",
  );
  const [districtDraft, setDistrictDraft] = useState(districtCode ?? "");
  const [districtPickerOpen, setDistrictPickerOpen] = useState(false);
  const [savingDistrict, setSavingDistrict] = useState(false);
  const [districtPickerError, setDistrictPickerError] = useState<string>();

  async function saveDistrict(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedDistrictCode = districtDraft.trim();
    if (!normalizedDistrictCode) {
      setDistrictPickerError("Masukkan nama wilayah atau kode kecamatan.");
      return;
    }

    setSavingDistrict(true);
    setDistrictPickerError(undefined);
    try {
      const response = await fetch("/api/v1/profile/location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ districtCode: normalizedDistrictCode }),
      });
      const body = (await response.json()) as {
        message?: string;
        user?: { districtCode?: string | null };
      };
      if (!response.ok) {
        throw new Error(body.message ?? "Wilayah gagal disimpan.");
      }
      if (typeof body.user?.districtCode !== "string") {
        throw new Error("Respons penyimpanan wilayah tidak valid.");
      }

      setSelectedDistrictCode(body.user.districtCode);
      setDistrictDraft(body.user.districtCode);
      setDistrictPickerOpen(false);
    } catch (requestError) {
      setDistrictPickerError(
        requestError instanceof Error
          ? requestError.message
          : "Wilayah gagal disimpan.",
      );
    } finally {
      setSavingDistrict(false);
    }
  }

  async function logout() {
    setLoggingOut(true);
    setLogoutError(undefined);
    try {
      const response = await fetch("/api/v1/auth/logout", { method: "POST" });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        throw new Error(body.message ?? "Gagal mengakhiri sesi.");
      }
      onLogout();
    } catch (requestError) {
      setLogoutError(
        requestError instanceof Error
          ? requestError.message
          : "Gagal mengakhiri sesi.",
      );
    } finally {
      setLoggingOut(false);
    }
  }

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
        setDashboardStale(Boolean(dashboardBody.stale));
        setLastSyncedAt(dashboardBody.lastSyncedAt ?? undefined);
        setDashboardSyncStatus(dashboardBody.syncStatus);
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

  useEffect(() => {
    let active = true;

    fetch("/api/v1/volcanoes/monitoring")
      .then(async (response) => {
        const body = (await response.json()) as {
          volcanoes?: VolcanoMonitoring[];
          message?: string;
        };
        if (!response.ok) {
          throw new Error(body.message ?? "Monitoring MAGMA gagal dimuat.");
        }
        if (active) setVolcanoMonitoring(body.volcanoes ?? []);
      })
      .catch((requestError) => {
        if (!active) return;
        setMonitoringError(
          requestError instanceof Error
            ? requestError.message
            : "Monitoring MAGMA gagal dimuat.",
        );
      });

    fetch("/api/v1/hazard-zones")
      .then(async (response) => {
        const body = (await response.json()) as {
          zones?: HazardZoneItem[];
          message?: string;
        };
        if (!response.ok) {
          throw new Error(body.message ?? "Data zona resmi gagal dimuat.");
        }
        if (active) setHazardZones(body.zones ?? []);
      })
      .catch((requestError) => {
        if (!active) return;
        setHazardZonesError(
          requestError instanceof Error
            ? requestError.message
            : "Data zona resmi gagal dimuat.",
        );
      });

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
  const heroVolcano = volcanoMonitoring?.[0];
  const isSafe = latestConfirmation?.status === "SAFE";
  const needsAssistance = latestConfirmation?.status === "NEEDS_ASSISTANCE";
  const safetyLabel = latestConfirmation
    ? isSafe
      ? "Aman"
      : "Butuh Bantuan"
    : "Belum dikonfirmasi";
  const magmaStatus = magmaStatusLabel(dashboardData?.volcanoStatus);
  const latestReports =
    volcanoMonitoring
      ?.filter((volcano) => volcano.reportDate || volcano.observation)
      .slice(0, 3) ?? [];
  const activeHazardZones =
    hazardZones?.filter((zone) => zone.status === "ACTIVE") ?? [];

  function openFeature(feature: CitizenFeatureKey) {
    setActiveFeature(feature);
  }

  return (
    <MobileShell className="kentong-mobile-app bg-[#F5F7FA] pb-[calc(76px+env(safe-area-inset-bottom))] md:grid md:grid-cols-[198px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:pb-0">
      <aside className="kentong-desktop-sidebar kentong-scrollbar hidden min-h-0 border-r border-[#E8EDF3] bg-white px-4 py-5 md:flex md:flex-col md:overflow-y-auto">
        <div className="kentong-sidebar-brand mb-7 flex flex-col items-center text-center">
          <KentongMark size={59} />
          <div className="mt-1">
            <p className="text-[17px] font-extrabold tracking-[-0.4px] text-[#172033]">
              KENTONG
            </p>
            <p className="mt-0.5 text-[9px] font-semibold text-[#627188]">
              Siap • Tanggap • Pulih
            </p>
          </div>
        </div>
        <nav aria-label="Navigasi desktop" className="kentong-sidebar-nav flex flex-col gap-1">
          {navigationItems.map((item) => (
            <button
              className={`flex h-11 items-center gap-3 rounded-[12px] px-3 text-left text-[13px] transition ${
                (item.key === "home" && !activeFeature) ||
                activeFeature === item.key
                  ? "bg-[#FFF7DF] font-semibold text-[#17243B]"
                  : "font-medium text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#17243B]"
              }`}
              key={item.key}
              onClick={() => {
                if (item.key === "home") setActiveFeature(undefined);
                else openFeature(item.key);
              }}
              type="button"
            >
              <Icon name={item.icon} size={20} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="kentong-sidebar-footer mt-auto space-y-2.5">
          <div className="kentong-sidebar-status overflow-hidden rounded-[16px] border border-[#E8EDF3] bg-[#F8FAFC]">
            <div className="kentong-sidebar-status-content p-3">
              <p className="text-[9px] font-bold uppercase tracking-[0.11em] text-[#64748B]">
                STATUS MAGMA
              </p>
              <p className="mt-1.5 truncate text-[12px] font-bold text-[#17243B]">
                {heroVolcano?.name ?? "Data belum tersedia"}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-[#A36A00]">
                {heroVolcano
                  ? activityLevelLabel(heroVolcano.level)
                  : magmaStatus ?? "Status resmi belum tersedia"}
              </p>
              <p className="mt-1 text-[9px] text-[#64748B]">
                {lastSyncedAt
                  ? `Sinkron ${formatRelativeTime(lastSyncedAt)}`
                  : "Waktu sinkron belum tersedia"}
              </p>
            </div>
            <div className="kentong-sidebar-image relative h-[72px]">
              <Image
                alt="Ilustrasi gunung api"
                className="object-cover object-[center_57%]"
                fill
                sizes="166px"
                src="/kentong/merapi.png"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#14243B]/65 via-[#14243B]/10 to-transparent" />
              <span className="absolute bottom-1.5 right-2 rounded-full bg-[#14243B]/55 px-1.5 py-0.5 text-[7px] font-medium text-white/90">
                Foto ilustrasi
              </span>
            </div>
          </div>
          {logoutError && (
            <p className="mb-2 rounded-[10px] bg-[#FEE2E2] px-3 py-2 text-[11px] text-[#DC2626]" role="alert">
              {logoutError}
            </p>
          )}
          <button
            className="flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-[12px] border border-[#E8EDF3] bg-white text-[11px] font-semibold text-[#203A5B] transition hover:border-[#FFC928] hover:bg-[#FFF9E8]"
            disabled={loggingOut}
            onClick={() => void logout()}
            type="button"
          >
            <Icon name="logout" size={16} />
            {loggingOut ? "Keluar..." : "Keluar"}
          </button>
        </div>
      </aside>

      <div className="relative min-w-0 md:flex md:min-h-0 md:flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-0 hidden h-[175px] bg-[radial-gradient(ellipse_at_76%_0%,rgba(255,217,102,0.28),transparent_48%),radial-gradient(ellipse_at_45%_-30%,rgba(196,211,245,0.35),transparent_54%)] lg:block"
        />
        <header className="relative z-10 flex h-[72px] shrink-0 items-center justify-between gap-2 border-b border-[#E8EDF3] bg-white px-3 sm:px-8 lg:h-[82px] lg:bg-white/75 lg:px-6 lg:backdrop-blur-xl">
          <div className="flex min-w-0 flex-1 items-center gap-2 md:flex-none">
            <div className="flex shrink-0 items-center gap-1.5 md:hidden">
              <KentongMark size={30} />
              <span className="text-[15px] font-extrabold tracking-[-0.45px] text-[#14243B]">
                KENTONG
              </span>
            </div>
            <button
              aria-label={`Pilih wilayah: ${selectedDistrictCode || "Wilayah belum dipilih"}`}
              className="flex h-[38px] min-w-0 max-w-[152px] items-center gap-1.5 rounded-full border border-[#E8EDF3] bg-[#F8FAFC] px-2.5 text-[11px] font-semibold text-[#203A5B] transition hover:border-[#FFC928] sm:max-w-none sm:px-3 sm:text-[13px]"
              onClick={() => {
                setDistrictDraft(selectedDistrictCode);
                setDistrictPickerError(undefined);
                setDistrictPickerOpen(true);
              }}
              type="button"
            >
              <Icon name="location" size={17} className="shrink-0 text-[#D99D00]" />
              <span className="min-w-0 truncate">
                {selectedDistrictCode || "Pilih wilayah"}
              </span>
              <Icon name="chevron-down" size={15} className="shrink-0" />
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              aria-label={`Notifikasi${notificationCount > 0 ? `, ${notificationCount} belum dibaca` : ""}`}
              className="relative flex size-10 items-center justify-center rounded-full text-[#14243B] transition hover:bg-[#F5F7FA]"
              onClick={() => openFeature("notifikasi")}
              type="button"
            >
              <Icon name="bell" size={21} />
              {notificationCount > 0 && (
                <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-[#DC4545] px-1 text-[9px] font-bold leading-4 text-white">
                  {notificationCount > 9 ? "9+" : notificationCount}
                </span>
              )}
            </button>
            <button
              aria-label={`Profil ${name}`}
              className="flex h-10 items-center justify-center gap-2 rounded-full px-1 text-[#14243B] transition hover:bg-[#F5F7FA] md:px-2"
              onClick={() => openFeature("profil")}
              type="button"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-[#FFF0C2] text-[12px] font-bold text-[#14243B]">
                {name.charAt(0).toUpperCase()}
              </span>
              <span className="hidden text-left md:block">
                <span className="block max-w-[140px] truncate text-[11px] font-semibold">
                  {name}
                </span>
                <span className="block text-[9px] text-[#64748B]">Warga</span>
              </span>
              <Icon name="chevron-down" size={14} className="hidden md:block" />
            </button>
          </div>
        </header>

        {districtPickerOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#14243B]/45 p-4">
            <form
              aria-labelledby="district-picker-title"
              aria-modal="true"
              className="w-full max-w-[420px] rounded-[20px] bg-white p-5 shadow-xl"
              onSubmit={(event) => void saveDistrict(event)}
              role="dialog"
            >
              <h2
                className="text-[18px] font-bold text-[#172033]"
                id="district-picker-title"
              >
                Pilih wilayah
              </h2>
              <p className="mt-1 text-[12px] leading-5 text-[#627188]">
                Masukkan nama wilayah atau kode kecamatan untuk pemantauan.
              </p>
              <label className="mt-4 block">
                <span className="mb-1.5 block text-[12px] font-semibold text-[#172033]">
                  Wilayah / kode kecamatan
                </span>
                <input
                  autoFocus
                  className="h-[46px] w-full rounded-[12px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#1F2937] outline-none focus:border-[#F5B800]"
                  maxLength={30}
                  onChange={(event) => setDistrictDraft(event.target.value)}
                  placeholder="Contoh: SLEMAN"
                  required
                  value={districtDraft}
                />
              </label>
              {districtPickerError && (
                <p className="mt-3 text-[12px] text-[#DC2626]" role="alert">
                  {districtPickerError}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  className="h-10 rounded-[12px] border border-[#E5E7EB] px-4 text-[13px] font-semibold text-[#627188] disabled:opacity-60"
                  disabled={savingDistrict}
                  onClick={() => setDistrictPickerOpen(false)}
                  type="button"
                >
                  Batal
                </button>
                <button
                  className="h-10 rounded-[12px] bg-[#F5B800] px-4 text-[13px] font-semibold text-[#172033] disabled:opacity-60"
                  disabled={savingDistrict}
                  type="submit"
                >
                  {savingDistrict ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="kentong-scrollbar relative z-[1] flex-1 overflow-y-auto px-4 pb-5 sm:px-8 lg:px-6 lg:pb-8">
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
          {dashboardStale && !error && !dashboardMessage && (
            <p
              className="mb-2 rounded-[10px] bg-[#FFF3C4] px-3 py-1.5 text-[11px] leading-4 text-[#92400E] lg:py-1 lg:text-[10px]"
              role="status"
            >
              {dashboardSyncStatus === "PARTIAL"
                ? "Sebagian data MAGMA belum berhasil diperbarui."
                : dashboardSyncStatus === "FAILED"
                  ? "Sinkronisasi MAGMA gagal. Data lama ditandai belum segar."
                  : "Data MAGMA belum berhasil diperbarui."}
              {lastSyncedAt
                ? ` Sinkronisasi terakhir: ${formatRelativeTime(lastSyncedAt)}.`
                : dashboardSyncStatus === "PARTIAL"
                  ? " Sinkronisasi lengkap belum tersedia."
                  : " Belum pernah sinkron."}
            </p>
          )}
          <p className="mb-3 text-[10px] leading-4 text-[#64748B]">
            Sumber: MAGMA Indonesia/PVMBG. Data diperbarui{" "}
            {lastSyncedAt ? formatRelativeTime(lastSyncedAt) : "belum tersedia"}.
            {" "}KENTONG bukan kanal peringatan resmi PVMBG/BPBD; ikuti informasi
            dan arahan resmi saat keadaan darurat.
          </p>

          <div className="lg:hidden">
          <section className="hidden pt-4 md:block md:pt-5">
            <p className="text-[12px] font-medium text-[#64748B]">
              {greetingForCurrentTime()}, {name}
            </p>
            <h1 className="mt-0.5 text-[21px] font-bold tracking-[-0.4px] text-[#14243B] md:text-[24px]">
              Pantauan wilayah Anda
            </h1>
          </section>

          <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
            <section className="relative isolate min-h-[356px] overflow-hidden rounded-[24px] bg-[#14243B] text-white shadow-[0_12px_28px_rgba(20,36,59,0.16)] md:hidden">
              <Image
                alt="Ilustrasi gunung api"
                className="object-cover object-[58%_center]"
                fill
                sizes="calc(100vw - 32px)"
                src="/kentong/merapi-hires.png"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#14243B] via-[#14243B]/70 to-[#14243B]/10" />
              <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 p-4">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#14243B]/55 px-3 py-1.5 text-[10px] font-semibold tracking-[0.04em] text-white backdrop-blur-sm">
                  <Icon name="warning" size={14} className="text-[#FFDA66]" />
                  {activeAlert ? "PERINGATAN DINI" : "PEMANTAUAN MAGMA"}
                </span>
                <span className="rounded-full bg-black/25 px-2.5 py-1.5 text-[10px] font-semibold text-white/90 backdrop-blur-sm">
                  SUMBER PVMBG
                </span>
              </div>
              <div className="absolute inset-x-0 bottom-0 p-5 pt-20">
                <p className="text-[13px] font-medium text-white/80">
                  Status Gunung {heroVolcano?.name ?? "belum tersedia"}
                </p>
                <h2 className="mt-1 text-[32px] font-bold leading-[1.1] tracking-[-0.8px] text-[#FFDA66]">
                  {heroVolcano
                    ? activityLevelLabel(heroVolcano.level)
                    : "Data belum tersedia"}
                </h2>
                <p className="mt-2 line-clamp-2 max-w-[34rem] text-[13px] leading-[1.45] text-white/90">
                  {activeAlert?.body ??
                    heroVolcano?.observation ??
                    (monitoringError
                      ? "Data monitoring MAGMA gagal dimuat. Coba perbarui kembali."
                      : "Laporan aktivitas resmi belum tersedia.")}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-white/75">
                  <span className="font-semibold text-white">
                    MAGMA Indonesia
                  </span>
                  <span aria-hidden="true">•</span>
                  <span>{formatReportDate(heroVolcano?.reportDate)}</span>
                  <span aria-hidden="true">•</span>
                  <span>Foto ilustrasi</span>
                </div>
                <button
                  className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-[#FFC928] px-5 text-[13px] font-bold text-[#14243B] transition hover:bg-[#FFDA66]"
                  onClick={() => openFeature("peringatan")}
                  type="button"
                >
                  Lihat detail
                  <Icon name="arrow-right" size={17} />
                </button>
              </div>
            </section>

            <section className="hidden min-h-[230px] overflow-hidden rounded-[24px] bg-[#14243B] text-white shadow-[0_12px_28px_rgba(20,36,59,0.14)] md:grid md:grid-cols-[1fr_0.9fr]">
              <div className="flex min-h-[230px] flex-col justify-center p-6">
                <div className="flex items-center gap-2 text-[10px] font-bold tracking-[0.12em] text-[#FFDA66]">
                  <Icon name="warning" size={16} />
                  {activeAlert ? "PERINGATAN DINI" : "PEMANTAUAN MAGMA"}
                </div>
                <p className="mt-4 text-[14px] font-medium text-white/80">
                  PVMBG · Gunung {heroVolcano?.name ?? "belum tersedia"}
                </p>
                <h2 className="mt-1 text-[30px] font-bold tracking-[-0.7px] text-[#FFDA66]">
                  {heroVolcano
                    ? activityLevelLabel(heroVolcano.level)
                    : "Data belum tersedia"}
                </h2>
                <p className="mt-2 line-clamp-3 text-[13px] leading-5 text-white/80">
                  {activeAlert?.body ??
                    heroVolcano?.observation ??
                    "Laporan aktivitas resmi belum tersedia."}
                </p>
                <button
                  className="mt-4 flex h-10 w-fit items-center gap-2 rounded-full bg-[#FFC928] px-5 text-[12px] font-bold text-[#14243B] transition hover:bg-[#FFDA66]"
                  onClick={() => openFeature("peringatan")}
                  type="button"
                >
                  Lihat detail
                  <Icon name="arrow-right" size={16} />
                </button>
              </div>
              <div className="relative min-h-[230px]">
                <Image
                  alt="Ilustrasi gunung api"
                  className="object-cover"
                  fill
                  sizes="(min-width:1024px) 480px, 40vw"
                  src="/kentong/merapi-hires.png"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#14243B]/45 via-transparent to-[#14243B]/10" />
                <span className="absolute bottom-3 right-3 rounded-full bg-black/35 px-2.5 py-1 text-[10px] text-white/90 backdrop-blur-sm">
                  Ilustrasi gunung
                </span>
              </div>
            </section>

            <button
              aria-label={`Buka status keselamatan: ${safetyLabel}`}
              className={`flex min-h-[82px] w-full items-center gap-2.5 rounded-[20px] border bg-white px-3 py-2.5 text-left shadow-[0_4px_14px_rgba(20,36,59,0.045)] transition hover:-translate-y-0.5 lg:min-h-0 lg:flex-col lg:items-start lg:justify-center lg:px-6 ${
                needsAssistance
                  ? "border-l-[3px] border-[#DC4545]"
                  : isSafe
                    ? "border-l-[3px] border-[#16A36A]"
                    : "border-l-[3px] border-[#E9A008]"
              }`}
              onClick={() => openFeature("keselamatan")}
              type="button"
            >
              <span
                className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
                  isSafe
                    ? "bg-[#E7F7EF] text-[#16A36A]"
                    : needsAssistance
                      ? "bg-[#FDECEC] text-[#DC4545]"
                      : "bg-[#FFF3D6] text-[#A36A00]"
                }`}
              >
                <Icon
                  name={needsAssistance ? "warning" : "shield"}
                  size={25}
                />
              </span>
              <span aria-hidden="true" className="h-10 w-px shrink-0 bg-[#E3EBE7]" />
              <span className="min-w-0 flex-1 lg:flex-none">
                <span className="block text-[12px] font-semibold leading-4 text-[#14243B]">
                  Keselamatan Anda
                </span>
                <span
                  className={`mt-0.5 block text-[20px] font-bold leading-6 tracking-[-0.4px] ${
                    isSafe
                      ? "text-[#168658]"
                      : needsAssistance
                        ? "text-[#C93636]"
                        : "text-[#203A5B]"
                  }`}
                >
                  {safetyLabel}
                </span>
                <span className="mt-0.5 block truncate text-[10px] leading-4 text-[#64748B]">
                  {latestConfirmation
                    ? `Diperbarui ${formatRelativeTime(latestConfirmation.createdAt)}`
                    : "Konfirmasi kondisi Anda"}
                </span>
              </span>
              <Icon name="chevron-right" size={20} className="shrink-0 text-[#64748B]" />
            </button>
          </div>

          <section
            aria-label="Akses cepat"
            className="mt-5 grid grid-cols-4 gap-2 sm:gap-3"
          >
            {menuItems.map((item) => (
              <button
                className="flex min-h-[94px] flex-col items-center justify-center gap-2 rounded-[20px] border border-[#E8EDF3] bg-white px-1.5 py-3 text-center text-[11px] font-semibold leading-4 text-[#203A5B] shadow-[0_3px_12px_rgba(20,36,59,0.04)] transition hover:-translate-y-0.5 hover:border-[#FFC928] sm:min-h-[104px] sm:text-[12px]"
                key={item.label}
                onClick={() => openFeature(item.feature)}
                type="button"
              >
                <span
                  className={`flex size-11 items-center justify-center rounded-[15px] ${item.tone}`}
                >
                  <Icon name={item.icon} size={22} />
                </span>
                {item.label}
              </button>
            ))}
          </section>

          <section className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className="h-6 w-1 rounded-full bg-[#FFC928]" />
                <h2 className="text-[18px] font-bold tracking-[-0.3px] text-[#14243B]">
                  Informasi Terbaru
                </h2>
              </div>
              <button
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#203A5B]"
                onClick={() => openFeature("peringatan")}
                type="button"
              >
                Lihat semua
                <Icon name="arrow-right" size={15} />
              </button>
            </div>

            <div className="space-y-2.5">
              {activeAlert && (
                <button
                  className="flex w-full items-center gap-3 rounded-[19px] border border-[#E8EDF3] bg-white p-3 text-left shadow-[0_3px_12px_rgba(20,36,59,0.04)]"
                  onClick={() => openFeature("peringatan")}
                  type="button"
                >
                  <span className="flex size-[62px] shrink-0 items-center justify-center rounded-[15px] bg-[#FFF3D6] text-[#A36A00]">
                    <Icon name="warning" size={25} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="inline-flex rounded-full bg-[#FFF3D6] px-2 py-0.5 text-[9px] font-bold text-[#8A5A00]">
                      {alertLevelLabel(activeAlert.level)}
                    </span>
                    <span className="mt-1 block truncate text-[13px] font-bold text-[#14243B]">
                      {activeAlert.title ?? "Peringatan aktif"}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-[#64748B]">
                      Instansi KENTONG ·{" "}
                      {formatRelativeTime(activeAlert.activatedAt)}
                    </span>
                  </span>
                  <Icon name="chevron-right" size={18} className="shrink-0 text-[#64748B]" />
                </button>
              )}
              {latestReports.slice(0, 2).map((report) => (
                <button
                  className="flex w-full items-center gap-3 rounded-[19px] border border-[#E8EDF3] bg-white p-3 text-left shadow-[0_3px_12px_rgba(20,36,59,0.04)]"
                  key={report.code}
                  onClick={() => openFeature("peringatan")}
                  type="button"
                >
                  <span className="relative flex size-[62px] shrink-0 items-center justify-center overflow-hidden rounded-[15px] bg-[#EAF1FF] text-[#3979D9]">
                    <Icon name="warning" size={24} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="inline-flex rounded-full bg-[#EAF1FF] px-2 py-0.5 text-[9px] font-bold text-[#315EA8]">
                      Laporan aktivitas
                    </span>
                    <span className="mt-1 block truncate text-[13px] font-bold text-[#14243B]">
                      Gunung {report.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] text-[#64748B]">
                      PVMBG · {formatReportDate(report.reportDate)}
                    </span>
                  </span>
                  <Icon name="chevron-right" size={18} className="shrink-0 text-[#64748B]" />
                </button>
              ))}
              {!activeAlert && latestReports.length === 0 && (
                <p className="rounded-[18px] border border-[#E8EDF3] bg-white px-4 py-5 text-[12px] leading-5 text-[#64748B]">
                  {monitoringError
                    ? monitoringError
                    : "Belum ada laporan MAGMA yang tersedia."}
                </p>
              )}
            </div>
          </section>

          <section className="mt-6 overflow-hidden rounded-[23px] bg-[#14243B] p-4 text-white shadow-[0_10px_26px_rgba(20,36,59,0.13)] sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#FFDA66]">
                  LAPISAN TERVERIFIKASI
                </p>
                <h2 className="mt-1 text-[17px] font-bold tracking-[-0.2px]">
                  Peta risiko bencana
                </h2>
                <p className="mt-1 text-[11px] leading-4 text-white/75">
                  {hazardZonesError
                    ? "Data zona resmi tidak dapat dimuat."
                    : hazardZones
                      ? activeHazardZones.length > 0
                        ? `${activeHazardZones.length} zona aktif terverifikasi di KENTONG.`
                        : "Belum ada zona bahaya resmi terverifikasi."
                      : "Memuat data zona resmi..."}
                </p>
              </div>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-white/10 text-[#FFDA66]">
                <Icon name="map" size={21} />
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/15 pt-3">
              <div className="flex items-center gap-5">
                <div>
                  <p className="text-[17px] font-bold">
                    {hazardZones ? activeHazardZones.length : "—"}
                  </p>
                  <p className="text-[9px] text-white/65">Zona resmi aktif</p>
                </div>
                <span className="h-8 w-px bg-white/15" />
                <div>
                  <p className="text-[17px] font-bold">
                    {summary ? summary.evacuationPoints?.length ?? 0 : "—"}
                  </p>
                  <p className="text-[9px] text-white/65">Titik evakuasi</p>
                </div>
              </div>
              <button
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#FFC928] px-3.5 text-[11px] font-bold text-[#14243B] transition hover:bg-[#FFDA66]"
                onClick={() => openFeature("peta")}
                type="button"
              >
                Buka peta
                <Icon name="arrow-right" size={15} />
              </button>
            </div>
            {hazardZones?.length === 0 && (
              <p className="mt-3 text-[10px] leading-4 text-white/60">
                Peta hanya menampilkan zona yang sudah diverifikasi; KENTONG
                tidak menggambar radius bahaya perkiraan.
              </p>
            )}
          </section>

          <section className="mt-5 pb-2">
            <h2 className="text-[13px] font-bold text-[#203A5B]">
              Fitur lainnya
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                className="flex h-12 items-center gap-2 rounded-[16px] border border-[#E8EDF3] bg-white px-3 text-[11px] font-semibold text-[#203A5B]"
                onClick={() => openFeature("laporan")}
                type="button"
              >
                <Icon name="megaphone" size={17} className="text-[#3979D9]" />
                Buat laporan
                <Icon name="chevron-right" size={15} className="ml-auto" />
              </button>
              <button
                className="flex h-12 items-center gap-2 rounded-[16px] border border-[#E8EDF3] bg-white px-3 text-[11px] font-semibold text-[#203A5B]"
                onClick={() => openFeature("ai")}
                type="button"
              >
                <Icon name="bot" size={17} className="text-[#3979D9]" />
                Asisten KENTONG
                <Icon name="chevron-right" size={15} className="ml-auto" />
              </button>
            </div>
          </section>
          </div>

          <div className="hidden lg:block">
            <section className="grid gap-4 pt-2 lg:grid-cols-[minmax(0,2.1fr)_minmax(285px,0.8fr)]">
              <article className="relative isolate min-h-[252px] overflow-hidden rounded-[17px] bg-[#14243B] text-white shadow-[0_12px_30px_rgba(20,36,59,0.13)]">
                <Image
                  alt="Ilustrasi gunung api"
                  className="object-cover object-[center_52%]"
                  fill
                  loading="eager"
                  sizes="(min-width:1280px) 60vw, 52vw"
                  src="/kentong/merapi-hires.png"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#0D1D33]/90 via-[#14243B]/42 to-[#14243B]/5" />
                <div className="relative z-10 flex min-h-[252px] max-w-[67%] flex-col items-start justify-center p-5 xl:p-6">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[9px] font-bold tracking-[0.08em] ${
                      activeAlert
                        ? "border-[#FFC928]/50 bg-[#FFC928] text-[#17243B]"
                        : "border-white/25 bg-[#14243B]/45 text-white"
                    }`}
                  >
                    <Icon name="warning" size={14} />
                    {activeAlert ? "PERINGATAN DINI" : "PEMANTAUAN MAGMA"}
                    <Icon name="chevron-down" size={12} />
                  </span>
                  <p className="mt-4 text-[13px] font-medium text-white/85">
                    Status Gunung {heroVolcano?.name ?? "belum tersedia"}
                  </p>
                  <h1 className="mt-0.5 text-[27px] font-bold leading-tight tracking-[-0.8px] text-[#FFC928] xl:text-[31px]">
                    {heroVolcano
                      ? activityLevelLabel(heroVolcano.level)
                      : "Status belum tersedia"}
                  </h1>
                  <p className="mt-2 line-clamp-2 text-[11px] leading-[1.55] text-white/90 xl:text-[12px]">
                    {activeAlert?.body ??
                      heroVolcano?.observation ??
                      (monitoringError
                        ? "Data monitoring MAGMA gagal dimuat."
                        : "Laporan aktivitas resmi belum tersedia.")}
                  </p>
                  <button
                    className="mt-4 inline-flex h-9 items-center gap-2 rounded-full bg-[#FFC928] px-4 text-[11px] font-bold text-[#14243B] transition hover:bg-[#FFDA66]"
                    onClick={() => openFeature("peringatan")}
                    type="button"
                  >
                    Lihat detail
                    <Icon name="arrow-right" size={15} />
                  </button>
                </div>
                <div className="absolute bottom-2.5 left-5 z-10 flex items-center gap-1.5 text-[8px] font-medium text-white/75 xl:left-6">
                  <span>MAGMA Indonesia</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatReportDate(heroVolcano?.reportDate)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Foto ilustrasi</span>
                </div>
                <div className="absolute right-3 top-3 z-10 hidden w-[39%] flex-col rounded-[16px] border border-white/40 bg-white/90 p-3 text-[#17243B] shadow-[0_8px_24px_rgba(20,36,59,0.14)] backdrop-blur-xl xl:flex">
                  <p className="mb-1.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#64748B]">
                    Ringkasan MAGMA
                  </p>
                  <div className="flex items-center gap-2.5 border-b border-[#E8EDF3] py-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#FDECEC] text-[#C93636]">
                      <Icon name="map" size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[9px] text-[#64748B]">Zona resmi aktif</span>
                      <span className="block truncate text-[10px] font-semibold">
                        {hazardZonesError
                          ? "Gagal memuat data"
                          : hazardZones
                            ? activeHazardZones.length
                              ? `${activeHazardZones.length} zona tercatat`
                              : "Data belum tersedia"
                            : "Memuat data"}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 border-b border-[#E8EDF3] py-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#EEF3FB] text-[#203A5B]">
                      <Icon name="location" size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[9px] text-[#64748B]">Lokasi gunung</span>
                      <span className="block truncate text-[10px] font-semibold">
                        {heroVolcano?.location ?? "Belum tercantum"}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 py-2">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#FFF3D6] text-[#A36A00]">
                      <Icon name="book" size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[9px] text-[#64748B]">Laporan PVMBG</span>
                      <span className="block truncate text-[10px] font-semibold">
                        {formatReportDate(heroVolcano?.reportDate)}
                      </span>
                    </span>
                  </div>
                </div>
              </article>

              <button
                aria-label={`Buka status keselamatan: ${safetyLabel}`}
                className={`flex min-h-[252px] flex-col rounded-[17px] border border-[#E8EDF3] bg-white p-4 text-left shadow-[0_5px_18px_rgba(20,36,59,0.05)] transition hover:border-[#D9E1EA] xl:p-5 ${
                  needsAssistance
                    ? "border-t-[3px] border-t-[#DC4545]"
                    : isSafe
                      ? "border-t-[3px] border-t-[#16A36A]"
                      : "border-t-[3px] border-t-[#E9A008]"
                }`}
                onClick={() => openFeature("keselamatan")}
                type="button"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold tracking-[-0.2px] text-[#17243B]">
                    Ringkasan Status
                  </span>
                  <span className="flex size-8 items-center justify-center rounded-[11px] bg-[#E7F7EF] text-[#168658]">
                    <Icon name="shield" size={18} />
                  </span>
                </span>
                <span className="mt-3 flex w-full items-center gap-3">
                  <span
                    className={`flex size-[68px] shrink-0 items-center justify-center rounded-full border-[5px] ${
                      isSafe
                        ? "border-[#DDF4E8] bg-[#E7F7EF]"
                        : needsAssistance
                          ? "border-[#FADADA] bg-[#FDECEC]"
                          : "border-[#F8E8BC] bg-[#FFF3D6]"
                    }`}
                  >
                    <span
                      className={`flex size-[48px] items-center justify-center rounded-full border-[4px] text-white ${
                        isSafe
                          ? "border-[#16A36A] bg-[#16A36A]"
                          : needsAssistance
                            ? "border-[#DC4545] bg-[#DC4545]"
                            : "border-[#E9A008] bg-[#E9A008]"
                      }`}
                    >
                      <Icon
                        name={isSafe ? "check" : needsAssistance ? "warning" : "shield"}
                        size={21}
                      />
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[9px] font-semibold text-[#64748B]">
                      Keselamatan Anda
                    </span>
                    <span
                      className={`mt-0.5 block text-[20px] font-bold tracking-[-0.4px] ${
                        isSafe
                          ? "text-[#168658]"
                          : needsAssistance
                            ? "text-[#C93636]"
                            : "text-[#203A5B]"
                      }`}
                    >
                      {safetyLabel}
                    </span>
                    <span className="mt-1 block text-[9px] leading-4 text-[#64748B]">
                      {latestConfirmation
                        ? `Tetap waspada · ${formatRelativeTime(latestConfirmation.createdAt)}`
                        : "Konfirmasi kondisi Anda untuk memberi kabar kepada petugas."}
                    </span>
                  </span>
                </span>
                <span className="mt-4 grid grid-cols-2 gap-2 border-t border-[#E8EDF3] pt-3">
                  <span className="min-w-0">
                    <span className="block text-[18px] font-bold text-[#14243B]">
                      {summary ? summary.alerts?.length ?? 0 : "—"}
                    </span>
                    <span className="mt-0.5 block text-[9px] text-[#64748B]">
                      Peringatan aktif
                    </span>
                  </span>
                  <span className="min-w-0 border-l border-[#E8EDF3] pl-3">
                    <span className="block text-[18px] font-bold text-[#14243B]">
                      {summary ? summary.evacuationPoints?.length ?? 0 : "—"}
                    </span>
                    <span className="mt-0.5 block text-[9px] text-[#64748B]">
                      Titik evakuasi
                    </span>
                  </span>
                </span>
                <span className="mt-auto flex w-full items-center justify-between border-t border-[#E8EDF3] pt-2.5 text-[10px] font-semibold text-[#203A5B]">
                  Perbarui status Anda
                  <Icon name="arrow-right" size={14} />
                </span>
              </button>
            </section>

            <section aria-label="Akses cepat" className="mt-4 grid grid-cols-6 gap-3">
              {desktopMenuItems.map((item) => (
                <button
                  className={`flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[16px] border px-2 py-2.5 text-center text-[10px] font-semibold text-[#203A5B] transition hover:-translate-y-0.5 hover:shadow-[0_8px_20px_rgba(20,36,59,0.08)] ${
                    item.feature === "peta"
                      ? "border-[#FFC928] bg-[#FFF7DF]"
                      : "border-[#E8EDF3] bg-white hover:border-[#E9D38A]"
                  }`}
                  key={item.label}
                  onClick={() => openFeature(item.feature)}
                  type="button"
                >
                  <span className={`flex size-9 items-center justify-center rounded-[12px] ${item.tone}`}>
                    <Icon name={item.icon} size={19} />
                  </span>
                  {item.label}
                </button>
              ))}
            </section>

            <div className="mt-4 grid grid-cols-12 items-start gap-4">
              <section className="col-span-5 min-w-0">
                <div className="mb-3 flex items-end justify-between gap-2">
                  <div>
                    <h2 className="border-l-[3px] border-[#FFC928] pl-2 text-[15px] font-bold tracking-[-0.3px] text-[#14243B]">
                      Informasi terbaru
                    </h2>
                  </div>
                  <button
                    className="mb-0.5 inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-[#203A5B] hover:text-[#A36A00]"
                    onClick={() => openFeature("peringatan")}
                    type="button"
                  >
                    Lihat semua <Icon name="arrow-right" size={13} />
                  </button>
                </div>
                <div className="overflow-hidden rounded-[16px] border border-[#E8EDF3] bg-white divide-y divide-[#EDF1F5]">
                  {activeAlert && (
                    <button
                      className="flex min-h-[62px] w-full items-center gap-2.5 px-2.5 py-1.5 text-left transition hover:bg-[#FFFCF2]"
                      onClick={() => openFeature("peringatan")}
                      type="button"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[11px] bg-[#FFF3D6] text-[#A36A00]">
                        <Icon name="warning" size={19} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="inline-flex rounded-full bg-[#FFF3D6] px-2 py-0.5 text-[8px] font-bold text-[#8A5A00]">
                          {alertLevelLabel(activeAlert.level)}
                        </span>
                        <span className="mt-1 block truncate text-[11px] font-bold text-[#14243B]">
                          {activeAlert.title ?? "Peringatan aktif"}
                        </span>
                        <span className="block truncate text-[9px] text-[#64748B]">
                          KENTONG · {formatRelativeTime(activeAlert.activatedAt)}
                        </span>
                      </span>
                      <span className="hidden shrink-0 items-center gap-1 text-[8px] text-[#64748B] sm:flex">
                        {formatRelativeTime(activeAlert.activatedAt)}
                        <Icon name="chevron-right" size={14} />
                      </span>
                    </button>
                  )}
                  {latestReports
                    .slice(0, activeAlert ? 2 : 3)
                    .map((report) => (
                    <button
                      className="flex min-h-[62px] w-full items-center gap-2.5 px-2.5 py-1.5 text-left transition hover:bg-[#F8FAFC]"
                      key={report.code}
                      onClick={() => openFeature("peringatan")}
                      type="button"
                    >
                      <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[11px] bg-[#EAF1FF] text-[#3979D9]">
                        <Icon name="warning" size={20} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="inline-flex rounded-full bg-[#EAF1FF] px-2 py-0.5 text-[8px] font-bold text-[#315EA8]">
                          Laporan aktivitas
                        </span>
                        <span className="mt-1 block truncate text-[11px] font-bold text-[#14243B]">
                          Gunung {report.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[9px] text-[#64748B]">
                          PVMBG
                        </span>
                      </span>
                      <span className="hidden shrink-0 items-center gap-1 text-[8px] text-[#64748B] sm:flex">
                        {formatReportDate(report.reportDate)}
                        <Icon name="chevron-right" size={14} />
                      </span>
                    </button>
                    ))}
                  {!activeAlert && latestReports.length === 0 && (
                    <p className="px-4 py-5 text-[10px] leading-5 text-[#64748B]">
                      {monitoringError
                        ? monitoringError
                        : "Belum ada laporan MAGMA yang tersedia."}
                    </p>
                  )}
                </div>
              </section>

              <section className="col-span-4 min-w-0">
                <div className="mb-3">
                  <h2 className="border-l-[3px] border-[#FFC928] pl-2 text-[15px] font-bold tracking-[-0.3px] text-[#14243B]">
                    Peta &amp; titik evakuasi
                  </h2>
                </div>
                <div className="overflow-hidden rounded-[17px] border border-[#E8EDF3] bg-white">
                  <div className="relative flex min-h-[158px] flex-col items-center justify-center overflow-hidden bg-[#EEF2F5] px-5 py-4 text-center">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 opacity-50 [background-image:linear-gradient(to_right,#d5dee7_1px,transparent_1px),linear-gradient(to_bottom,#d5dee7_1px,transparent_1px)] [background-size:28px_28px]"
                    />
                    <span className="relative flex size-10 items-center justify-center rounded-full bg-white text-[#64748B] shadow-sm">
                      <Icon name="map" size={20} />
                    </span>
                    <p className="relative mt-2 text-[11px] font-semibold text-[#203A5B]">
                      {hazardZonesError
                        ? "Data zona resmi tidak dapat dimuat"
                        : hazardZones
                          ? activeHazardZones.length
                            ? `${activeHazardZones.length} zona resmi tercatat`
                            : "Layer geospasial resmi belum tersedia"
                          : "Memuat data zona resmi..."}
                    </p>
                    <p className="relative mt-1 max-w-[250px] text-[9px] leading-4 text-[#64748B]">
                      KENTONG tidak menggambar zona atau lokasi pada peta tanpa koordinat resmi.
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="min-w-0 text-[9px] text-[#64748B]">
                      Titik evakuasi terdaftar:{" "}
                      <strong className="text-[#203A5B]">
                        {summary ? summary.evacuationPoints?.length ?? 0 : "—"}
                      </strong>
                    </span>
                    <button
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#FFF3C4] px-3 text-[9px] font-bold text-[#6C4A00] transition hover:bg-[#FFE89A]"
                      onClick={() => openFeature("peta")}
                      type="button"
                    >
                      Buka peta <Icon name="arrow-right" size={13} />
                    </button>
                  </div>
                </div>
                {activeHazardZones.length > 0 && (
                  <p className="mt-2 line-clamp-2 text-[9px] leading-4 text-[#64748B]">
                    Zona terverifikasi: {activeHazardZones.slice(0, 3).map((zone) => zone.name).join(", ")}
                  </p>
                )}
              </section>

              <div className="col-span-3 min-w-0 space-y-3">
                <button
                  className="group relative flex min-h-[148px] w-full flex-col justify-end overflow-hidden rounded-[16px] bg-gradient-to-br from-[#203A5B] via-[#14243B] to-[#0C1A2C] p-3.5 text-left text-white shadow-[0_6px_18px_rgba(20,36,59,0.1)]"
                  onClick={() => openFeature("bantuan")}
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -right-7 -top-8 size-[126px] rounded-full border border-white/10 bg-white/[0.03]"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-4 top-4 flex size-[62px] items-center justify-center rounded-full border border-[#FFDA66]/40 bg-[#FFC928] text-[#14243B] shadow-[0_8px_24px_rgba(255,201,40,0.2)] transition-transform group-hover:rotate-[-7deg]"
                  >
                    <Icon name="megaphone" size={32} />
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute right-[74px] top-[25px] h-[2px] w-3 rotate-[-28deg] rounded-full bg-[#FFDA66]"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-[76px] top-[47px] h-[2px] w-2.5 rounded-full bg-[#FFDA66]"
                  />
                  <span className="relative mb-auto inline-flex w-fit rounded-full border border-white/15 bg-white/10 px-2 py-1 text-[8px] font-semibold tracking-[0.07em] text-[#FFDA66]">
                    BANTUAN WARGA
                  </span>
                  <span className="relative block max-w-[70%] text-[13px] font-bold leading-5">
                    Butuh bantuan?
                  </span>
                  <span className="relative mt-0.5 block max-w-[75%] text-[8px] leading-3 text-white/75">
                    Laporkan kebutuhan darurat kepada petugas.
                  </span>
                  <span className="relative mt-2.5 inline-flex h-7 w-fit items-center gap-1 rounded-full bg-[#FFC928] px-3 text-[8px] font-bold text-[#14243B]">
                    Laporkan sekarang <Icon name="arrow-right" size={12} />
                  </span>
                </button>
                <button
                  className="flex min-h-[82px] w-full items-center gap-2.5 overflow-hidden rounded-[16px] border border-[#E8EDF3] bg-white p-2.5 text-left transition hover:border-[#E9D38A]"
                  onClick={() => openFeature("edukasi")}
                  type="button"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-[#FFF3D6] text-[#A36A00]">
                    <Icon name="book" size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-[9px] font-bold leading-3 text-[#14243B]">Panduan kesiapsiagaan</span>
                    <span className="mt-0.5 line-clamp-2 block text-[8px] leading-3 text-[#64748B]">Langkah keselamatan resmi saat erupsi</span>
                  </span>
                  <span className="relative hidden h-[60px] w-[56px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#FFF7DF] xl:flex">
                    <Image
                      alt="Ilustrasi pemandangan gunung untuk panduan"
                      className="object-cover opacity-55"
                      fill
                      sizes="56px"
                      src="/kentong/merapi.png"
                    />
                    <span className="absolute inset-0 bg-gradient-to-r from-[#FFF7DF]/90 via-transparent to-transparent" />
                    <span className="absolute bottom-1 right-1 rounded bg-white/80 px-1 text-[6px] font-semibold text-[#64748B]">
                      ILUSTRASI
                    </span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <MobileBottomNav
        active="home"
        onNavigate={(key) => {
          if (key === "home") setActiveFeature(undefined);
          if (key === "peta") openFeature("peta");
          if (key === "evakuasi") openFeature("evakuasi");
          if (key === "bantuan") openFeature("bantuan");
          if (key === "profil") openFeature("profil");
        }}
      />
    </MobileShell>
  );
}
