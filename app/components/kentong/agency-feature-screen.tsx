"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AgencyBottomNav, type AgencyNavKey } from "./agency-bottom-nav";
import { Icon, type IconName } from "./icons";
import { MobileShell } from "./mobile-shell";
import { KentongMark } from "./brand";

export type AgencyFeatureKey =
  | "command"
  | "monitoring"
  | "peringatan"
  | "zona"
  | "evakuasi"
  | "warga"
  | "bantuan"
  | "cakupan"
  | "pemulihan"
  | "edukasi";

type ApiResponse = {
  message?: string;
};

type AgencySummary = {
  reports?: number;
  evacuationSites?: number;
  occupiedPeople?: number;
  registeredCitizens?: number;
  activeAlerts?: number;
  openAidNeeds?: number;
  activeRecoveryProjects?: number;
};

type AlertItem = {
  id: string;
  volcanoCode: string;
  title: string;
  body: string;
  level: "INFO" | "WATCH" | "WARNING" | "EVACUATE";
  status: string;
  activatedAt?: string | null;
};

type HazardZone = {
  id: string;
  name: string;
  volcanoCode: string;
  status: "DRAFT" | "ACTIVE" | "RETIRED";
  sourceAuthority: string;
  sourceUrl: string;
  geometryGeoJson: unknown;
};

type EvacuationPoint = {
  id: string;
  name: string;
  address: string;
  capacity: number;
  status: "OPEN" | "FULL" | "CLOSED";
  occupancy: number;
  availableCapacity: number;
};

type AidNeed = {
  id: string;
  item: string;
  description?: string | null;
  quantity: number;
  allocated: number;
  fulfilled: number;
  unit: string;
  priority: string;
  status: string;
  district?: string | null;
};

type RecoveryProject = {
  id: string;
  title: string;
  description: string;
  type: "REHABILITATION" | "RECONSTRUCTION" | "PSYCHOSOCIAL" | "EDUCATION";
  status: "PLANNED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";
  progress: number;
  district?: string | null;
};

type EducationArticle = {
  id: string;
  title: string;
  category: string;
  content: string;
  publishedAt?: string | null;
};

type CitizenReport = {
  id: string;
  title: string;
  description: string;
  status: string;
  type: string;
  createdAt: string;
};

type SafetyConfirmation = {
  id: string;
  status: "SAFE" | "NEEDS_ASSISTANCE";
  note?: string | null;
  createdAt: string;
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

type FeatureData = Record<string, unknown>;

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const rawBody = await response.text();
  let body: ApiResponse & FeatureData = {};

  if (rawBody) {
    try {
      body = JSON.parse(rawBody) as ApiResponse & FeatureData;
    } catch {
      throw new Error("Server mengembalikan respons yang tidak valid.");
    }
  }

  if (!response.ok) {
    throw new Error(body.message ?? "Permintaan gagal.");
  }

  return body as T;
}

function useApiData<T>(url: string) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    fetchJson<T>(url)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Data gagal dimuat.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey, url]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(undefined);
    setReloadKey((key) => key + 1);
  }, []);

  return { data, loading, error, reload };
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

function formatWibTime(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value;
  const minute = parts.find((part) => part.type === "minute")?.value;
  return hour && minute ? `${hour}.${minute}` : null;
}

function formatReportDate(value?: string | null) {
  if (!value) return "Belum tersedia";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "Belum tersedia";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatActivityStatus(value: string | null) {
  return value?.replace(/\s+\(([^)]+)\)/, " • $1") ?? "Status belum tersedia";
}

function activityBadgeClass(level: number | null) {
  if (level === 1) return "bg-[#DCFCE7] text-[#166534]";
  if (level === 2) return "bg-[#FFF3C4] text-[#172033]";
  if (level === 3) return "bg-[#FFEDD5] text-[#9A3412]";
  if (level === 4) return "bg-[#FEE2E2] text-[#DC2626]";
  return "bg-[#F1F5F9] text-[#627188]";
}

function alertLevelLabel(level?: AlertItem["level"]) {
  switch (level) {
    case "EVACUATE":
      return "Awas";
    case "WARNING":
      return "Siaga";
    case "WATCH":
      return "Waspada";
    default:
      return "Belum tersedia";
  }
}

function LoadingState() {
  return (
    <p className="rounded-[16px] bg-white px-4 py-3 text-[13px] text-[#627188]">
      Memuat data...
    </p>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <p
      className="rounded-[16px] bg-[#FEE2E2] px-4 py-3 text-[13px] leading-5 text-[#DC2626]"
      role="alert"
    >
      {message}
    </p>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-5 text-[13px] leading-6 text-[#627188]">
      {message}
    </section>
  );
}

function AgencyPageShell({
  title,
  onBack,
  onRefresh,
  backIcon,
  refreshIcon,
  active,
  onNavigate,
  children,
}: {
  title: string;
  onBack: () => void;
  onRefresh?: () => void;
  backIcon?: ReactNode;
  refreshIcon?: ReactNode;
  active: AgencyNavKey;
  onNavigate: (key: AgencyNavKey) => void;
  children: ReactNode;
}) {
  return (
    <MobileShell className="bg-[#F8FAFC] md:grid md:grid-cols-[190px_minmax(0,1fr)]">
      <aside className="hidden border-r border-[#E5E7EB] bg-[#172033] px-5 py-8 text-white md:flex md:flex-col">
        <div className="mb-8 flex items-center gap-3">
          <KentongMark size={38} />
          <div>
            <p className="text-[18px] font-extrabold tracking-[-0.4px]">
              KENTONG
            </p>
            <p className="mt-0.5 text-[10px] font-semibold text-[#F5B800]">
              Portal Instansi
            </p>
          </div>
        </div>
        <nav aria-label="Navigasi desktop instansi" className="flex flex-col gap-2">
          {[
            ["dashboard", "Command Center", "home"],
            ["peringatan", "Peringatan", "megaphone"],
            ["logistik", "Logistik", "shield"],
            ["analitik", "MAGMA & Analitik", "map"],
          ].map(([key, label, icon]) => (
            <button
              className={`flex h-12 items-center gap-3 rounded-[14px] px-4 text-left text-[13px] ${
                active === key
                  ? "bg-[#F5B800] font-semibold text-[#172033]"
                  : "font-medium text-white/75 hover:bg-white/10"
              }`}
              key={key}
              onClick={() => onNavigate(key as AgencyNavKey)}
              type="button"
            >
              <Icon name={icon as IconName} size={20} />
              {label}
            </button>
          ))}
        </nav>
        <div className="mt-auto rounded-[18px] border border-white/10 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F5B800]">
            Sistem
          </p>
          <p className="mt-2 text-[12px] leading-5 text-white/70">
            Sinkronisasi dan distribusi terpantau dari pusat operasi.
          </p>
        </div>
      </aside>
      <div className="min-w-0 md:flex md:min-h-0 md:flex-col">
      <header className="flex h-[72px] shrink-0 items-center justify-between bg-[#172033] px-4 lg:h-[82px] lg:px-10">
        {title === "Command Center" ? (
          <span className="size-10" />
        ) : (
          <button
            aria-label="Kembali"
            className="flex size-10 items-center justify-center rounded-full text-white"
            onClick={onBack}
            type="button"
          >
            {backIcon ?? <Icon name="arrow-left" size={22} />}
          </button>
        )}
        <div className="min-w-0 text-center md:text-left">
          <p className="hidden text-[10px] font-bold uppercase tracking-[0.16em] text-[#F5B800] md:block">
            Pusat Operasional
          </p>
          <h1 className="truncate text-[17px] font-bold tracking-[-0.1px] text-white">
            {title}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden h-8 items-center rounded-full border border-white/10 bg-white/5 px-3 text-[11px] font-semibold text-white/75 md:flex">
            Instansi
          </span>
          {onRefresh ? (
            <button
              aria-label="Perbarui data"
              className="flex size-10 items-center justify-center rounded-full text-white"
              onClick={onRefresh}
              type="button"
            >
              {refreshIcon ?? <Icon name="refresh" size={20} />}
            </button>
          ) : (
            <span className="size-10" />
          )}
        </div>
      </header>
      <div className="kentong-scrollbar flex-1 overflow-y-auto px-4 pb-[82px] pt-4 sm:px-8 lg:px-12 lg:pb-12">
        <div className="mx-auto w-full max-w-[1184px]">{children}</div>
      </div>
      <AgencyBottomNav active={active} onNavigate={onNavigate} />
      </div>
    </MobileShell>
  );
}

function CommandCenterScreen({
  name,
  onOpenFeature,
  onLogout,
}: {
  name: string;
  onOpenFeature: (feature: AgencyFeatureKey) => void;
  onLogout: () => void;
}) {
  const summary = useApiData<AgencySummary>("/api/v1/agency/summary");
  const coverage = useApiData<{
    coverage: Array<{ district: string | null; remaining: number }>;
  }>("/api/v1/agency/aid-coverage");
  const alerts = useApiData<{ alerts: AlertItem[] }>("/api/v1/alerts");
  const reports = useApiData<{ reports: CitizenReport[] }>("/api/v1/reports");
  const confirmations = useApiData<{
    confirmations: SafetyConfirmation[];
  }>("/api/v1/safety-confirmations");
  const dashboard = useApiData<{
    stale?: boolean;
    syncStatus?: string;
  }>("/api/dashboard");
  const loading =
    summary.loading ||
    coverage.loading ||
    alerts.loading ||
    reports.loading ||
    confirmations.loading ||
    dashboard.loading;
  const error =
    summary.error ??
    coverage.error ??
    alerts.error ??
    reports.error ??
    confirmations.error ??
    dashboard.error;
  const aidRemaining =
    coverage.data?.coverage?.reduce(
      (total, item) => total + item.remaining,
      0,
    ) ?? 0;
  const activeAlert = alerts.data?.alerts?.[0];
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string>();

  async function logout() {
    setLoggingOut(true);
    setLogoutError(undefined);
    try {
      await fetchJson("/api/v1/auth/logout", { method: "POST" });
      onLogout();
    } catch (requestError) {
      setLogoutError(
        requestError instanceof Error
          ? requestError.message
          : "Keluarga akun gagal.",
      );
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <AgencyPageShell
      title="Command Center"
      onBack={() => undefined}
      active="dashboard"
      onNavigate={(key) => {
        if (key === "dashboard") return;
        if (key === "peringatan") onOpenFeature("peringatan");
        if (key === "logistik") onOpenFeature("bantuan");
        if (key === "analitik") onOpenFeature("monitoring");
      }}
    >
      <section className="rounded-[24px] bg-[#172033] p-5 text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F5B800]">
              BPBD DIY • PVMBG TERPADU
            </p>
            <h2 className="mt-1 text-[24px] font-bold">Command Center</h2>
            <p className="mt-1 text-[12px] text-white/70">
              {name} • Penanganan bencana vulkanik terpadu
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
              dashboard.data?.stale ||
              dashboard.data?.syncStatus === "FAILED" ||
              dashboard.data?.syncStatus === "NOT_SYNCED" ||
              !dashboard.data
                ? "bg-[#F59E0B] text-[#172033]"
                : "bg-[#16A34A] text-white"
            }`}
          >
            {dashboard.data?.stale ||
            dashboard.data?.syncStatus === "FAILED" ||
            dashboard.data?.syncStatus === "NOT_SYNCED" ||
            !dashboard.data
              ? "Tidak sinkron"
              : "Sinkron"}
          </span>
        </div>
        <div className="mt-3 flex justify-end">
          <button
            className="rounded-full border border-white/20 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60"
            disabled={loggingOut}
            onClick={() => void logout()}
            type="button"
          >
            {loggingOut ? "Memproses..." : "Keluar"}
          </button>
        </div>
        {logoutError && (
          <p className="mt-2 rounded-[12px] bg-[#FEE2E2] px-3 py-2 text-[12px] text-[#DC2626]">
            {logoutError}
          </p>
        )}
        {loading && <LoadingState />}
        {error && <ErrorState message={error} />}
        {!loading && !error && (
          <div className="mt-5 grid grid-cols-3 gap-2">
            {[
              ["Warga Terdaftar", summary.data?.registeredCitizens ?? 0],
              ["Pengungsi", summary.data?.occupiedPeople ?? 0],
              ["Posko", summary.data?.evacuationSites ?? 0],
            ].map(([label, value]) => (
              <div
                className="rounded-[16px] bg-white p-3 text-center text-[#172033]"
                key={String(label)}
              >
                <p className="text-[11px] text-[#627188]">{label}</p>
                <p className="mt-1 text-[20px] font-bold">{value}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          className="rounded-[20px] border border-[#E5E7EB] bg-white p-4 text-left"
          onClick={() => onOpenFeature("warga")}
          type="button"
        >
          <span className="text-[12px] text-[#627188]">Butuh Bantuan</span>
          <span className="mt-1 block text-[22px] font-bold text-[#DC2626]">
            {confirmations.data?.confirmations?.filter(
              (item) => item.status === "NEEDS_ASSISTANCE",
            ).length ?? 0}
          </span>
        </button>
        <button
          className="rounded-[20px] border border-[#E5E7EB] bg-white p-4 text-left"
          onClick={() => onOpenFeature("evakuasi")}
          type="button"
        >
          <span className="text-[12px] text-[#627188]">Posko Aktif</span>
          <span className="mt-1 block text-[22px] font-bold text-[#172033]">
            {summary.data?.evacuationSites ?? 0}
          </span>
        </button>
      </div>

      <section className="mt-4 rounded-[20px] border border-[#E5E7EB] bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-[#172033]">
            Status Gunung Api
          </h2>
          <span className="rounded-full bg-[#FFF3C4] px-3 py-1 text-[11px] font-semibold text-[#92400E]">
            {activeAlert
              ? alertLevelLabel(activeAlert.level)
              : "Belum tersedia"}
          </span>
        </div>
        <p className="mt-2 text-[12px] text-[#627188]">
          Alert aktif: {summary.data?.activeAlerts ?? 0}
        </p>
      </section>

      <section className="mt-4 rounded-[20px] border border-[#E5E7EB] bg-white p-4">
        <h2 className="text-[15px] font-semibold text-[#172033]">
          Distribusi Bantuan Logistik
        </h2>
        <p className="mt-2 text-[12px] text-[#627188]">
          Kebutuhan terbuka: {summary.data?.openAidNeeds ?? 0}
        </p>
        <p className="mt-1 text-[12px] text-[#627188]">
          Sisa kebutuhan: {aidRemaining}
        </p>
      </section>

      <section className="mt-4">
        <h2 className="text-[15px] font-semibold text-[#172033]">
          Modul Operasional Instansi
        </h2>
        <div className="mt-3 grid grid-cols-3 gap-3">
          {[
            ["monitoring", "MAGMA", "map"],
            ["zona", "Zona Bahaya", "location"],
            ["evakuasi", "Evakuasi", "walk"],
            ["warga", "Data Warga", "person"],
            ["pemulihan", "Pemulihan", "shield"],
            ["edukasi", "Edukasi", "book"],
          ].map(([feature, label, icon]) => (
            <button
              className="flex min-h-[94px] flex-col items-center justify-center gap-2 rounded-[20px] border border-[#E5E7EB] bg-white text-[12px] font-semibold text-[#172033]"
              key={feature}
              onClick={() => onOpenFeature(feature as AgencyFeatureKey)}
              type="button"
            >
              <Icon name={icon as "map"} size={22} />
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-4 rounded-[20px] border border-[#E5E7EB] bg-white p-4">
        <h2 className="text-[15px] font-semibold text-[#172033]">
          Aktivitas Terbaru
        </h2>
        <div className="mt-3 space-y-3">
          {alerts.data?.alerts?.slice(0, 2).map((alert) => (
            <p className="text-[12px] leading-5 text-[#627188]" key={alert.id}>
              {alert.title} • {formatRelativeTime(alert.activatedAt)}
            </p>
          ))}
          {reports.data?.reports?.slice(0, 2).map((report) => (
            <p className="text-[12px] leading-5 text-[#627188]" key={report.id}>
              {report.title} • {formatRelativeTime(report.createdAt)}
            </p>
          ))}
          {!alerts.data?.alerts?.length && !reports.data?.reports?.length && (
            <p className="text-[12px] text-[#627188]">
              Belum ada aktivitas terbaru.
            </p>
          )}
        </div>
      </section>
    </AgencyPageShell>
  );
}

function MonitoringScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  const dashboard = useApiData<{
    data?: Record<string, unknown>;
    syncStatus?: string;
    lastSyncedAt?: string | null;
    latestRunError?: string | null;
    stale?: boolean;
  }>("/api/dashboard");
  const volcanoes = useApiData<{ volcanoes: VolcanoMonitoring[] }>(
    "/api/v1/volcanoes/monitoring",
  );
  const syncStatus = dashboard.data?.syncStatus;
  const syncIsSuccessful = syncStatus === "SUCCESS";
  const cacheIsFresh = syncIsSuccessful && !dashboard.data?.stale;
  const syncIsFailed = syncStatus === "FAILED";
  const syncTime = formatWibTime(dashboard.data?.lastSyncedAt);
  const syncBannerClass = cacheIsFresh
    ? "border-[#16A34A]/30 bg-[#DCFCE7]"
    : syncIsFailed
      ? "border-[#DC2626]/30 bg-[#FEE2E2]"
      : "border-[#F5B800]/40 bg-[#FFF9E8]";
  const syncTextClass = cacheIsFresh
    ? "text-[#166534]"
    : syncIsFailed
      ? "text-[#DC2626]"
      : "text-[#92400E]";
  const syncMarkerClass = cacheIsFresh
    ? "bg-[#16A34A]"
    : syncIsFailed
      ? "bg-[#DC2626]"
      : "bg-[#F5B800]";

  function reloadCachedData() {
    dashboard.reload();
    volcanoes.reload();
  }

  return (
    <AgencyPageShell
      title="Monitoring MAGMA"
      onBack={onBack}
      backIcon={
        <Image
          alt=""
          height={22}
          src="/figma-monitor-icon-1.svg"
          width={22}
        />
      }
      refreshIcon={
        <Image
          alt=""
          height={20}
          src="/figma-monitor-icon-2.svg"
          width={20}
        />
      }
      active="analitik"
      onNavigate={onNavigate}
      onRefresh={reloadCachedData}
    >
      {dashboard.loading || volcanoes.loading ? (
        <LoadingState />
      ) : (
        <>
          {dashboard.error && <ErrorState message={dashboard.error} />}
          <section
            className={`flex min-h-[78px] items-center justify-between gap-3 rounded-[20px] border p-[15px] ${syncBannerClass}`}
          >
            <div className="flex min-w-0 items-center gap-[10px]">
              <span
                aria-hidden="true"
                className={`size-[10px] shrink-0 rounded-full ${syncMarkerClass}`}
              />
              <div className="min-w-0">
                <p className={`text-[12px] font-semibold leading-4 ${syncTextClass}`}>
                  {cacheIsFresh
                    ? "API MAGMA Indonesia Tersinkron"
                    : syncIsSuccessful
                      ? "Data MAGMA perlu diperbarui"
                    : syncIsFailed
                      ? "Sinkronisasi MAGMA Belum Berhasil"
                      : "Sinkronisasi MAGMA Belum Dijalankan"}
                </p>
                <p className={`text-[12px] leading-4 ${syncTextClass}`}>
                  Sumber Resmi: PVMBG • Badan Geologi ESDM
                </p>
                {dashboard.data?.latestRunError && (
                  <p className="text-[11px] leading-4 text-[#DC2626]">
                    {dashboard.data.latestRunError}
                  </p>
                )}
              </div>
            </div>
            <p className={`shrink-0 text-[12px] leading-4 ${syncTextClass} font-[family-name:var(--font-source-code-pro)]`}>
              {syncTime ?? "--.--"}
              <br />
              WIB
            </p>
          </section>
          <section className="mt-3">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Daftar Gunung Api Terpantau
            </h2>
            <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
              {volcanoes.error ? (
                <ErrorState message={volcanoes.error} />
              ) : volcanoes.data?.volcanoes?.length ? (
                volcanoes.data.volcanoes.map((volcano, index) => (
                  <article
                    className={`flex flex-col gap-2 rounded-[20px] bg-white shadow-[0px_1px_1px_#0000000d] ${
                      index === 0
                        ? "border-2 border-[#F5B800] p-[18px]"
                        : "border border-[#E5E7EB] p-[17px]"
                    }`}
                    key={volcano.code}
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-[17px] font-bold leading-[22px] tracking-[-0.1px] text-[#172033]">
                          Gunung {volcano.name}
                        </h3>
                        {(volcano.location || volcano.elevation !== null) && (
                          <p className="text-[12px] leading-4 text-[#627188]">
                            {volcano.location}
                              {volcano.location && volcano.elevation !== null && " • "}
                              {volcano.elevation !== null &&
                                `${new Intl.NumberFormat("id-ID").format(volcano.elevation)} mdpl`}
                          </p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-[10px] py-1 text-[11px] font-semibold leading-[14px] tracking-[0.2px] ${activityBadgeClass(volcano.level)}`}
                      >
                        {formatActivityStatus(volcano.activityStatus)}
                      </span>
                    </div>
                    {(volcano.observation || volcano.seismicSummary) && (
                      <div className="line-clamp-3 text-[12px] leading-4 text-[#1F2937]">
                        {volcano.observation && <p>{volcano.observation}</p>}
                        {volcano.seismicSummary && (
                          <p>{volcano.seismicSummary}</p>
                        )}
                      </div>
                    )}
                    <div className="flex w-full items-start justify-between gap-2 border-t border-[#E5E7EB] pt-[9px]">
                      <p className="font-[family-name:var(--font-source-code-pro)] text-[12px] leading-4 text-[#627188]">
                        Update: {formatReportDate(volcano.reportDate)}
                        {volcano.reportTime && (
                          <>
                            , {volcano.reportTime}
                            {volcano.reportTimeZone
                              ? ` ${volcano.reportTimeZone}`
                              : ""}
                          </>
                        )}
                      </p>
                      <p className="max-w-[48%] text-right text-[11px] font-semibold leading-[14px] tracking-[0.2px] text-[#172033]">
                        Riwayat: {volcano.statusHistory ?? "Belum tersedia"}
                      </p>
                    </div>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada data gunung api tersinkron." />
              )}
            </div>
          </section>
        </>
      )}
    </AgencyPageShell>
  );
}

function AlertManagementScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{ alerts: AlertItem[] }>(
    "/api/v1/alerts",
  );
  const volcanoes = useApiData<{
    volcanoes: Array<{ code: string; name: string }>;
  }>("/api/v1/volcanoes");
  const [volcanoCode, setVolcanoCode] = useState("");
  const sourceEndpoint = "/api/v2/volcano/list/status";
  const source = useApiData<{
    contentHash?: string;
    sourceUpdatedAt?: string | null;
  }>(
    `/api/v1/magma/resources?endpoint=${encodeURIComponent(sourceEndpoint)}`,
  );
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [officialSourceUrl, setOfficialSourceUrl] = useState("");
  const [officialRecommendation, setOfficialRecommendation] = useState("");
  const [level, setLevel] = useState<AlertItem["level"]>("WATCH");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(undefined);
    try {
      if (!source.data?.contentHash) {
        throw new Error(
          "Snapshot MAGMA untuk sumber peringatan belum tersedia. Jalankan sinkronisasi terlebih dahulu.",
        );
      }
      if (!volcanoCode) {
        throw new Error("Pilih gunung api dari data MAGMA.");
      }
      await fetchJson("/api/v1/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volcanoCode,
          sourceEndpoint,
          sourceHash: source.data.contentHash,
          officialSourceUrl,
          officialRecommendation,
          title,
          body,
          level,
        }),
      });
      setMessage("Peringatan berhasil dibuat sebagai draft.");
      reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Peringatan gagal dibuat.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Peringatan"
      onBack={onBack}
      onRefresh={reload}
      active="peringatan"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-4">
          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Peringatan Aktif
            </h2>
            <div className="mt-3 space-y-3">
              {data?.alerts?.length ? (
                data.alerts.map((alert) => (
                  <article
                    className="rounded-[16px] border border-[#E5E7EB] p-4"
                    key={alert.id}
                  >
                    <p className="text-[12px] font-semibold text-[#627188]">
                      {alert.volcanoCode} • {alert.level}
                    </p>
                    <h3 className="mt-1 text-[15px] font-semibold text-[#172033]">
                      {alert.title}
                    </h3>
                    <p className="mt-1 text-[12px] leading-5 text-[#627188]">
                      {alert.body}
                    </p>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada peringatan aktif." />
              )}
            </div>
          </section>

          <form
            className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
            onSubmit={submit}
          >
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Buat Peringatan Baru
            </h2>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Gunung api
              <select
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setVolcanoCode(event.target.value)}
                required
                value={volcanoCode}
              >
                <option value="">Pilih gunung api</option>
                {volcanoes.data?.volcanoes?.map((volcano) => (
                  <option key={volcano.code} value={volcano.code}>
                    {volcano.name} ({volcano.code})
                  </option>
                ))}
              </select>
            </label>
            <p className="mt-3 rounded-[12px] bg-[#FFF9E8] px-3 py-2 text-[11px] leading-5 text-[#92400E]">
              Sumber snapshot: {source.data?.contentHash ? "tersedia" : "belum tersedia"}
              {source.data?.sourceUpdatedAt
                ? ` • pembaruan sumber ${source.data.sourceUpdatedAt}`
                : ""}
            </p>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Judul
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setTitle(event.target.value)}
                required
                value={title}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Deskripsi
              <textarea
                className="mt-2 min-h-[96px] w-full resize-none rounded-[12px] border border-[#E5E7EB] p-3 text-[14px]"
                onChange={(event) => setBody(event.target.value)}
                required
                value={body}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              URL sumber resmi
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setOfficialSourceUrl(event.target.value)}
                placeholder="https://..."
                required
                type="url"
                value={officialSourceUrl}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Rekomendasi resmi
              <textarea
                className="mt-2 min-h-[96px] w-full resize-none rounded-[12px] border border-[#E5E7EB] p-3 text-[14px]"
                onChange={(event) =>
                  setOfficialRecommendation(event.target.value)
                }
                required
                value={officialRecommendation}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Tingkat Keparahan
              <select
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) =>
                  setLevel(event.target.value as AlertItem["level"])
                }
                value={level}
              >
                <option value="INFO">Informasi</option>
                <option value="WATCH">Waspada</option>
                <option value="WARNING">Peringatan</option>
                <option value="EVACUATE">Evakuasi</option>
              </select>
            </label>
            {message && (
              <p
                className={`mt-3 rounded-[12px] px-3 py-2 text-[12px] ${
                  message.includes("berhasil")
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : "bg-[#FEE2E2] text-[#DC2626]"
                }`}
                role="alert"
              >
                {message}
              </p>
            )}
            <button
              className="mt-4 h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting ? "Memproses..." : "Publikasikan Peringatan"}
            </button>
          </form>
        </div>
      )}
    </AgencyPageShell>
  );
}

function ZoneManagementScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{ zones: HazardZone[] }>(
    "/api/v1/hazard-zones",
  );
  const volcanoes = useApiData<{
    volcanoes: Array<{ code: string; name: string }>;
  }>("/api/v1/volcanoes");
  const [name, setName] = useState("");
  const [volcanoCode, setVolcanoCode] = useState("");
  const [sourceAuthority, setSourceAuthority] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [geometry, setGeometry] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(undefined);
    try {
      const geometryGeoJson = JSON.parse(geometry);
      await fetchJson("/api/v1/hazard-zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          volcanoCode,
          geometryGeoJson,
          sourceAuthority,
          sourceTitle,
          sourceUrl,
        }),
      });
      setMessage("Zona bahaya berhasil dibuat sebagai draft.");
      reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Zona bahaya gagal dibuat.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Zona Bahaya"
      onBack={onBack}
      onRefresh={reload}
      active="peringatan"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-4">
          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Lapisan Kawasan Rawan Bencana
            </h2>
            <div className="mt-3 space-y-3">
              {data?.zones?.length ? (
                data.zones.map((zone) => (
                  <article
                    className="rounded-[16px] border border-[#E5E7EB] p-4"
                    key={zone.id}
                  >
                    <p className="text-[12px] font-semibold text-[#627188]">
                      {zone.volcanoCode} • {zone.status}
                    </p>
                    <h3 className="mt-1 text-[15px] font-semibold text-[#172033]">
                      {zone.name}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#627188]">
                      {zone.sourceAuthority}
                    </p>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada zona bahaya." />
              )}
            </div>
          </section>

          <form
            className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
            onSubmit={submit}
          >
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Tambah Zona
            </h2>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Nama zona
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setName(event.target.value)}
                required
                value={name}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Gunung api
              <select
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setVolcanoCode(event.target.value)}
                required
                value={volcanoCode}
              >
                <option value="">Pilih gunung api</option>
                {volcanoes.data?.volcanoes?.map((volcano) => (
                  <option key={volcano.code} value={volcano.code}>
                    {volcano.name} ({volcano.code})
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Otoritas sumber
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setSourceAuthority(event.target.value)}
                required
                value={sourceAuthority}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Judul dokumen sumber
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setSourceTitle(event.target.value)}
                required
                value={sourceTitle}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              URL sumber resmi
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setSourceUrl(event.target.value)}
                required
                type="url"
                value={sourceUrl}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              GeoJSON Polygon
              <textarea
                className="mt-2 min-h-[120px] w-full resize-none rounded-[12px] border border-[#E5E7EB] p-3 font-mono text-[12px]"
                onChange={(event) => setGeometry(event.target.value)}
                required
                value={geometry}
              />
            </label>
            {message && (
              <p
                className={`mt-3 rounded-[12px] px-3 py-2 text-[12px] ${
                  message.includes("berhasil")
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : "bg-[#FEE2E2] text-[#DC2626]"
                }`}
                role="alert"
              >
                {message}
              </p>
            )}
            <button
              className="mt-4 h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting ? "Memproses..." : "Simpan Zona"}
            </button>
          </form>
        </div>
      )}
    </AgencyPageShell>
  );
}

function EvacuationManagementScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{
    points: EvacuationPoint[];
  }>("/api/v1/evacuation-points");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [capacity, setCapacity] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(undefined);
    try {
      await fetchJson("/api/v1/evacuation-points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          address,
          latitude: Number(latitude),
          longitude: Number(longitude),
          capacity: Number(capacity),
          status: "OPEN",
        }),
      });
      setMessage("Posko evakuasi berhasil dibuat.");
      reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Posko evakuasi gagal dibuat.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Evakuasi"
      onBack={onBack}
      onRefresh={reload}
      active="peringatan"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-4">
          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Posko & Titik Kumpul
            </h2>
            <div className="mt-3 space-y-3">
              {data?.points?.length ? (
                data.points.map((point) => (
                  <article
                    className="rounded-[16px] border border-[#E5E7EB] p-4"
                    key={point.id}
                  >
                    <p className="text-[12px] font-semibold text-[#627188]">
                      {point.status}
                    </p>
                    <h3 className="mt-1 text-[15px] font-semibold text-[#172033]">
                      {point.name}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#627188]">
                      {point.address}
                    </p>
                    <p className="mt-2 text-[12px] font-semibold text-[#172033]">
                      Kapasitas {point.capacity} • Tersedia{" "}
                      {point.availableCapacity}
                    </p>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada titik evakuasi." />
              )}
            </div>
          </section>

          <form
            className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
            onSubmit={submit}
          >
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Tambah Posko
            </h2>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Nama
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setName(event.target.value)}
                required
                value={name}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Alamat
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setAddress(event.target.value)}
                required
                value={address}
              />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block text-[12px] font-semibold text-[#172033]">
                Latitude
                <input
                  className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                  onChange={(event) => setLatitude(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={latitude}
                />
              </label>
              <label className="block text-[12px] font-semibold text-[#172033]">
                Longitude
                <input
                  className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                  onChange={(event) => setLongitude(event.target.value)}
                  required
                  step="any"
                  type="number"
                  value={longitude}
                />
              </label>
            </div>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Kapasitas
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                min="1"
                onChange={(event) => setCapacity(event.target.value)}
                required
                type="number"
                value={capacity}
              />
            </label>
            {message && (
              <p
                className={`mt-3 rounded-[12px] px-3 py-2 text-[12px] ${
                  message.includes("berhasil")
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : "bg-[#FEE2E2] text-[#DC2626]"
                }`}
                role="alert"
              >
                {message}
              </p>
            )}
            <button
              className="mt-4 h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting ? "Memproses..." : "Tambah Posko"}
            </button>
          </form>
        </div>
      )}
    </AgencyPageShell>
  );
}

function CitizenMonitoringScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  const summary = useApiData<AgencySummary>("/api/v1/agency/summary");
  const reports = useApiData<{ reports: CitizenReport[] }>("/api/v1/reports");
  const confirmations = useApiData<{
    confirmations: SafetyConfirmation[];
  }>("/api/v1/safety-confirmations");

  return (
    <AgencyPageShell
      title="Pemantauan Warga"
      onBack={onBack}
      active="dashboard"
      onNavigate={onNavigate}
    >
      {summary.loading || reports.loading || confirmations.loading ? (
        <LoadingState />
      ) : (
        <>
          {(summary.error || reports.error || confirmations.error) && (
            <ErrorState
              message={
                summary.error ??
                reports.error ??
                confirmations.error ??
                "Data gagal dimuat."
              }
            />
          )}
          <section className="grid grid-cols-2 gap-3">
            {[
              ["Warga Terdaftar", summary.data?.registeredCitizens ?? 0],
              ["Terkonfirmasi Aman", confirmations.data?.confirmations?.filter((item) => item.status === "SAFE").length ?? 0],
              ["Belum Konfirmasi", summary.data?.registeredCitizens ?? 0],
              ["Butuh Bantuan", confirmations.data?.confirmations?.filter((item) => item.status === "NEEDS_ASSISTANCE").length ?? 0],
            ].map(([label, value]) => (
              <div
                className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
                key={String(label)}
              >
                <p className="text-[12px] text-[#627188]">{label}</p>
                <p className="mt-1 text-[22px] font-bold text-[#172033]">
                  {value}
                </p>
              </div>
            ))}
          </section>
          <section className="mt-4 rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Laporan Warga
            </h2>
            <div className="mt-3 space-y-3">
              {reports.data?.reports?.length ? (
                reports.data.reports.slice(0, 8).map((report) => (
                  <article
                    className="rounded-[16px] border border-[#E5E7EB] p-4"
                    key={report.id}
                  >
                    <h3 className="text-[14px] font-semibold text-[#172033]">
                      {report.title}
                    </h3>
                    <p className="mt-1 text-[12px] leading-5 text-[#627188]">
                      {report.description}
                    </p>
                    <p className="mt-2 text-[11px] text-[#627188]">
                      {report.status} • {formatRelativeTime(report.createdAt)}
                    </p>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada laporan warga." />
              )}
            </div>
          </section>
        </>
      )}
    </AgencyPageShell>
  );
}

function AidManagementScreen({
  onBack,
  onNavigate,
  onOpenFeature,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
  onOpenFeature: (feature: AgencyFeatureKey) => void;
}) {
  const needs = useApiData<{ needs: AidNeed[] }>("/api/v1/aid-needs");
  const distributions = useApiData<{ distributions: Array<{ id: string; status: string; quantity: number }> }>(
    "/api/v1/aid-distributions",
  );
  const [item, setItem] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("");
  const [priority, setPriority] = useState<
    "LOW" | "MEDIUM" | "HIGH" | "URGENT"
  >("MEDIUM");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(undefined);
    try {
      await fetchJson("/api/v1/aid-needs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item,
          quantity: Number(quantity),
          unit,
          priority,
        }),
      });
      setMessage("Kebutuhan bantuan berhasil dibuat.");
      needs.reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Kebutuhan bantuan gagal dibuat.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Bantuan"
      onBack={onBack}
      onRefresh={needs.reload}
      active="logistik"
      onNavigate={onNavigate}
    >
      {needs.loading || distributions.loading ? (
        <LoadingState />
      ) : (
        <div className="space-y-4">
          {(needs.error || distributions.error) && (
            <ErrorState message={needs.error ?? distributions.error ?? "Data gagal dimuat."} />
          )}
          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Kebutuhan Terverifikasi
            </h2>
            <div className="mt-3 space-y-3">
              {needs.data?.needs?.length ? (
                needs.data.needs.map((need) => (
                  <article
                    className="rounded-[16px] border border-[#E5E7EB] p-4"
                    key={need.id}
                  >
                    <p className="text-[12px] font-semibold text-[#627188]">
                      {need.priority} • {need.status}
                    </p>
                    <h3 className="mt-1 text-[15px] font-semibold text-[#172033]">
                      {need.item}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#627188]">
                      {need.quantity} {need.unit} • Terpenuhi {need.fulfilled}
                    </p>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada kebutuhan bantuan." />
              )}
            </div>
          </section>

          <form
            className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
            onSubmit={submit}
          >
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Buat Kebutuhan Bantuan
            </h2>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Item
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setItem(event.target.value)}
                required
                value={item}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Jumlah
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                min="1"
                onChange={(event) => setQuantity(event.target.value)}
                required
                type="number"
                value={quantity}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Satuan
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setUnit(event.target.value)}
                placeholder="contoh: paket, kg, liter"
                required
                value={unit}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Prioritas
              <select
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) =>
                  setPriority(
                    event.target.value as
                      | "LOW"
                      | "MEDIUM"
                      | "HIGH"
                      | "URGENT",
                  )
                }
                value={priority}
              >
                <option value="LOW">Rendah</option>
                <option value="MEDIUM">Sedang</option>
                <option value="HIGH">Tinggi</option>
                <option value="URGENT">Kritis</option>
              </select>
            </label>
            {message && (
              <p
                className={`mt-3 rounded-[12px] px-3 py-2 text-[12px] ${
                  message.includes("berhasil")
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : "bg-[#FEE2E2] text-[#DC2626]"
                }`}
                role="alert"
              >
                {message}
              </p>
            )}
            <button
              className="mt-4 h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting ? "Memproses..." : "Simpan Kebutuhan"}
            </button>
          </form>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Riwayat Penyaluran Terbaru
            </h2>
            <div className="mt-3 space-y-3">
              {distributions.data?.distributions?.length ? (
                distributions.data.distributions.map((distribution) => (
                  <article
                    className="rounded-[16px] border border-[#E5E7EB] p-4"
                    key={distribution.id}
                  >
                    <p className="text-[12px] font-semibold text-[#627188]">
                      {distribution.status}
                    </p>
                    <p className="mt-1 text-[15px] font-semibold text-[#172033]">
                      {distribution.quantity} paket
                    </p>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada riwayat penyaluran." />
              )}
            </div>
          </section>

          <button
            className="h-[48px] w-full rounded-[16px] border border-[#E5E7EB] bg-white text-[14px] font-semibold text-[#172033]"
            onClick={() => onOpenFeature("cakupan")}
            type="button"
          >
            Monitoring Cakupan Bantuan
          </button>
        </div>
      )}
    </AgencyPageShell>
  );
}

function AidCoverageScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{
    coverage: Array<{
      district: string | null;
      needs: number;
      requested: number;
      allocated: number;
      fulfilled: number;
      remaining: number;
    }>;
  }>("/api/v1/agency/aid-coverage");

  return (
    <AgencyPageShell
      title="Cakupan Bantuan"
      onBack={onBack}
      onRefresh={reload}
      active="logistik"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-3">
          {data?.coverage?.length ? (
            data.coverage.map((item, index) => (
              <article
                className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
                key={`${item.district ?? "all"}-${index}`}
              >
                <h2 className="text-[15px] font-semibold text-[#172033]">
                  {item.district ?? "Wilayah belum ditentukan"}
                </h2>
                <p className="mt-1 text-[12px] text-[#627188]">
                  Permintaan: {item.requested} • Dialokasikan: {item.allocated}
                </p>
                <p className="mt-1 text-[12px] text-[#627188]">
                  Terpenuhi: {item.fulfilled} • Sisa: {item.remaining}
                </p>
              </article>
            ))
          ) : (
            <EmptyState message="Belum ada data cakupan bantuan." />
          )}
        </div>
      )}
    </AgencyPageShell>
  );
}

function RecoveryScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{
    projects: RecoveryProject[];
  }>("/api/v1/recovery-projects");

  return (
    <AgencyPageShell
      title="Manajemen Pemulihan"
      onBack={onBack}
      onRefresh={reload}
      active="logistik"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-3">
          {data?.projects?.length ? (
            data.projects.map((project) => (
              <article
                className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
                key={project.id}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-[#172033]">
                    {project.title}
                  </h2>
                  <span className="text-[11px] font-semibold text-[#627188]">
                    {project.progress}% • {project.status}
                  </span>
                </div>
                <div className="mt-3 h-2 rounded-full bg-[#F1F5F9]">
                  <div
                    className="h-full rounded-full bg-[#F5B800]"
                    style={{ width: `${project.progress}%` }}
                  />
                </div>
                <p className="mt-3 text-[12px] leading-5 text-[#627188]">
                  {project.description}
                </p>
              </article>
            ))
          ) : (
            <EmptyState message="Belum ada program pemulihan." />
          )}
        </div>
      )}
    </AgencyPageShell>
  );
}

function EducationManagementScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate: (key: AgencyNavKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{
    articles: EducationArticle[];
  }>("/api/v1/education");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(undefined);
    try {
      await fetchJson("/api/v1/education", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category,
          content,
          published: true,
        }),
      });
      setMessage("Artikel berhasil dibuat dan diterbitkan.");
      reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Artikel gagal dibuat.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Edukasi"
      onBack={onBack}
      onRefresh={reload}
      active="analitik"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-4">
          <form
            className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
            onSubmit={submit}
          >
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Buat Artikel Baru
            </h2>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Judul
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setTitle(event.target.value)}
                required
                value={title}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Kategori
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                onChange={(event) => setCategory(event.target.value)}
                required
                value={category}
              />
            </label>
            <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
              Konten
              <textarea
                className="mt-2 min-h-[120px] w-full resize-none rounded-[12px] border border-[#E5E7EB] p-3 text-[14px]"
                onChange={(event) => setContent(event.target.value)}
                required
                value={content}
              />
            </label>
            {message && (
              <p
                className={`mt-3 rounded-[12px] px-3 py-2 text-[12px] ${
                  message.includes("berhasil")
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : "bg-[#FEE2E2] text-[#DC2626]"
                }`}
                role="alert"
              >
                {message}
              </p>
            )}
            <button
              className="mt-4 h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting ? "Memproses..." : "Terbitkan Artikel"}
            </button>
          </form>

          <section>
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Daftar Konten Edukasi
            </h2>
            <div className="mt-3 space-y-3">
              {data?.articles?.length ? (
                data.articles.map((article) => (
                  <article
                    className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
                    key={article.id}
                  >
                    <p className="text-[11px] font-semibold text-[#627188]">
                      {article.category}
                    </p>
                    <h3 className="mt-1 text-[15px] font-semibold text-[#172033]">
                      {article.title}
                    </h3>
                    <p className="mt-1 text-[12px] leading-5 text-[#627188]">
                      {article.content}
                    </p>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada konten edukasi." />
              )}
            </div>
          </section>
        </div>
      )}
    </AgencyPageShell>
  );
}

export function AgencyApp({
  name,
  onLogout,
}: {
  name: string;
  onLogout: () => void;
}) {
  const [feature, setFeature] = useState<AgencyFeatureKey>("command");

  const onNavigate = (key: AgencyNavKey) => {
    if (key === "dashboard") setFeature("command");
    if (key === "peringatan") setFeature("peringatan");
    if (key === "logistik") setFeature("bantuan");
    if (key === "analitik") setFeature("monitoring");
  };

  const onBack = () => setFeature("command");

  switch (feature) {
    case "command":
      return (
        <CommandCenterScreen
          name={name}
          onOpenFeature={setFeature}
          onLogout={onLogout}
        />
      );
    case "monitoring":
      return (
        <MonitoringScreen onBack={onBack} onNavigate={onNavigate} />
      );
    case "peringatan":
      return (
        <AlertManagementScreen onBack={onBack} onNavigate={onNavigate} />
      );
    case "zona":
      return (
        <ZoneManagementScreen onBack={onBack} onNavigate={onNavigate} />
      );
    case "evakuasi":
      return (
        <EvacuationManagementScreen
          onBack={onBack}
          onNavigate={onNavigate}
        />
      );
    case "warga":
      return (
        <CitizenMonitoringScreen onBack={onBack} onNavigate={onNavigate} />
      );
    case "bantuan":
      return (
        <AidManagementScreen
          onBack={onBack}
          onNavigate={onNavigate}
          onOpenFeature={setFeature}
        />
      );
    case "cakupan":
      return (
        <AidCoverageScreen onBack={onBack} onNavigate={onNavigate} />
      );
    case "pemulihan":
      return (
        <RecoveryScreen onBack={onBack} onNavigate={onNavigate} />
      );
    case "edukasi":
      return (
        <EducationManagementScreen
          onBack={onBack}
          onNavigate={onNavigate}
        />
      );
  }
}
