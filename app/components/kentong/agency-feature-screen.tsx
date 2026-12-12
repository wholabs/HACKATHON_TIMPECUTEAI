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

type GeoJsonPosition = [number, number, ...number[]];
type GeoJsonPolygon = GeoJsonPosition[][];
type GeoJsonGeometry =
  | { type: "Polygon"; coordinates: GeoJsonPolygon }
  | { type: "MultiPolygon"; coordinates: GeoJsonPolygon[] };

type HazardZone = {
  id: string;
  name: string;
  volcanoCode: string;
  status: "DRAFT" | "ACTIVE" | "RETIRED";
  sourceAuthority: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceIssuedAt: string | null;
  sourceExpiresAt: string | null;
  geometryGeoJson: GeoJsonGeometry;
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
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status:
    | "OPEN"
    | "APPROVED"
    | "PARTIALLY_FULFILLED"
    | "FULFILLED"
    | "REJECTED";
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

type AidDistribution = {
  id: string;
  needId: string;
  quantity: number;
  status: "PREPARING" | "DISPATCHED" | "DELIVERED" | "RECEIVED" | "CANCELLED";
  recipient?: string | null;
  dispatchedAt?: string | null;
  receivedAt?: string | null;
};

type RecoveryProject = {
  id: string;
  title: string;
  description: string;
  type: "REHABILITATION" | "RECONSTRUCTION" | "PSYCHOSOCIAL" | "EDUCATION";
  status: "PLANNED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";
  progress: number;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  startsAt?: string | null;
  targetAt?: string | null;
};

type EducationArticle = {
  id: string;
  title: string;
  category: string;
  content: string;
  sourceUrl?: string | null;
  publishedAt?: string | null;
};

const aidStatusLabel: Record<string, string> = {
  OPEN: "Menunggu verifikasi",
  APPROVED: "Disetujui",
  PARTIALLY_FULFILLED: "Sebagian terpenuhi",
  FULFILLED: "Terpenuhi",
  REJECTED: "Ditolak",
};

const aidPriorityLabel: Record<AidNeed["priority"], string> = {
  LOW: "Rendah",
  MEDIUM: "Sedang",
  HIGH: "Tinggi",
  URGENT: "Darurat",
};

const recoveryStatusLabel: Record<RecoveryProject["status"], string> = {
  PLANNED: "Direncanakan",
  IN_PROGRESS: "Berjalan",
  BLOCKED: "Terhambat",
  COMPLETED: "Selesai",
};

const distributionNextStep: Partial<
  Record<
    AidDistribution["status"],
    { status: "DISPATCHED" | "DELIVERED" | "RECEIVED"; label: string }
  >
> = {
  PREPARING: { status: "DISPATCHED", label: "Tandai dikirim" },
  DISPATCHED: { status: "DELIVERED", label: "Tandai tiba" },
  DELIVERED: { status: "RECEIVED", label: "Konfirmasi diterima" },
};

const distributionStatusLabel: Record<AidDistribution["status"], string> = {
  PREPARING: "Disiapkan",
  DISPATCHED: "Dikirim",
  DELIVERED: "Tiba",
  RECEIVED: "Diterima",
  CANCELLED: "Dibatalkan",
};

const recoverySections = [
  {
    type: "REHABILITATION",
    label: "Rehabilitasi",
    icon: "/kentong/figma-recovery-rehab.svg",
    iconBackground: "bg-[#FFF3C4]",
    progressColor: "bg-[#F5B800]",
  },
  {
    type: "RECONSTRUCTION",
    label: "Rekonstruksi",
    icon: "/kentong/figma-recovery-reconstruction.svg",
    iconBackground: "bg-[#DBEAFE]",
    progressColor: "bg-[#2563EB]",
  },
  {
    type: "PSYCHOSOCIAL",
    label: "Pemulihan Psikososial",
    icon: "/kentong/figma-recovery-psychosocial.svg",
    iconBackground: "bg-[#DCFCE7]",
    progressColor: "bg-[#16A34A]",
  },
  {
    type: "EDUCATION",
    label: "Edukasi",
    icon: "/kentong/figma-education-create.svg",
    iconBackground: "bg-[#DBEAFE]",
    progressColor: "bg-[#2563EB]",
  },
] as const;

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
  const [reloadKey, setReloadKey] = useState(0);
  const [request, setRequest] = useState<{
    url: string;
    key: number;
    error?: string;
  }>({ url, key: -1 });

  useEffect(() => {
    let active = true;

    fetchJson<T>(url)
      .then((result) => {
        if (active) {
          setData(result);
          setRequest({ url, key: reloadKey });
        }
      })
      .catch((requestError) => {
        if (active) {
          setRequest({
            url,
            key: reloadKey,
            error:
              requestError instanceof Error
                ? requestError.message
                : "Data gagal dimuat.",
          });
        }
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
  const requestIsCurrent = request.url === url && request.key === reloadKey;

  return {
    data,
    loading: !requestIsCurrent,
    error: requestIsCurrent ? request.error : undefined,
    reload,
  };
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

function agencyNavKey(feature: AgencyFeatureKey): AgencyNavKey {
  if (feature === "peringatan" || feature === "zona" || feature === "evakuasi") {
    return "peringatan";
  }
  if (feature === "bantuan" || feature === "cakupan" || feature === "pemulihan") {
    return "logistik";
  }
  if (feature === "monitoring" || feature === "edukasi") {
    return "analitik";
  }
  return "dashboard";
}

function AgencyPageShell({
  title,
  subtitle,
  onBack,
  onRefresh,
  backIcon,
  refreshIcon,
  headerAction,
  hideBackButton = false,
  alignTitleLeft = false,
  active,
  onNavigate,
  children,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  onRefresh?: () => void;
  backIcon?: ReactNode;
  refreshIcon?: ReactNode;
  headerAction?: ReactNode;
  hideBackButton?: boolean;
  alignTitleLeft?: boolean;
  active: AgencyNavKey;
  onNavigate: (key: AgencyNavKey) => void;
  children: ReactNode;
}) {
  return (
    <MobileShell className="bg-[#F8FAFC]">
      <header className="flex h-[72px] shrink-0 items-center justify-between bg-[#172033] px-4 lg:h-[82px] lg:px-10">
        <button
          aria-label="Kembali"
          className="flex size-10 items-center justify-center rounded-full text-white"
          onClick={onBack}
          type="button"
        >
          {backIcon ?? <Icon name="arrow-left" size={22} />}
        </button>
        <h1 className="text-[17px] font-bold tracking-[-0.1px] text-white">
          {title}
        </h1>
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
      </header>
      <div className="kentong-scrollbar flex-1 overflow-y-auto px-4 pb-[82px] pt-4 sm:px-8 lg:px-12 lg:pb-[82px]">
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
  const [name, setName] = useState("Zona Bahaya Merapi");
  const [sourceUrl, setSourceUrl] = useState("https://bpbd.jogjaprov.go.id/");
  const [geometry, setGeometry] = useState(
    JSON.stringify({
      type: "Polygon",
      coordinates: [
        [
          [110.38, -7.52],
          [110.48, -7.52],
          [110.48, -7.42],
          [110.38, -7.42],
          [110.38, -7.52],
        ],
      ],
    }),
  );
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();
  const [zoneActionMessage, setZoneActionMessage] = useState<string>();
  const [zoneActionError, setZoneActionError] = useState(false);
  const [retiringZoneId, setRetiringZoneId] = useState<string>();
  const [verifyingZoneId, setVerifyingZoneId] = useState<string>();
  const [selectedVolcano, setSelectedVolcano] = useState<string>();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const zones = data?.zones ?? [];
  const volcanoCodes = (volcanoes.data?.volcanoes ?? []).map(
    (volcano) => volcano.code,
  );
  const activeVolcano =
    selectedVolcano && volcanoCodes.includes(selectedVolcano)
      ? selectedVolcano
      : volcanoCodes[0] ?? "";
  const selectedZones = zones.filter(
    (zone) => zone.volcanoCode === activeVolcano,
  );
  const unmappedZones = zones.filter(
    (zone) => !volcanoCodes.includes(zone.volcanoCode),
  );
  const geometryZones = selectedZones.length ? selectedZones : unmappedZones;
  const zoneGeometryPaths = getZoneGeometryPaths(geometryZones);
  const volcanoLabel =
    volcanoes.data?.volcanoes.find(
      (volcano) =>
        volcano.code.toUpperCase() === activeVolcano.toUpperCase(),
    )?.name ??
    (activeVolcano
      ? `Gunung ${activeVolcano
          .toLowerCase()
          .replace(/(^|-)([a-z])/g, (_, separator: string, letter: string) =>
            `${separator}${letter.toUpperCase()}`,
          )}`
      : "Gunung api belum tersedia");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeVolcano) {
      setMessage("Data gunung dari MAGMA belum tersedia.");
      return;
    }
    if (sourceIssuedAt && sourceExpiresAt && sourceExpiresAt <= sourceIssuedAt) {
      setMessage("Tanggal berlaku harus setelah tanggal terbit.");
      return;
    }
    setSubmitting(true);
    setMessage(undefined);
    try {
      const geometryGeoJson = JSON.parse(geometry);
      await fetchJson("/api/v1/hazard-zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          volcanoCode: "MERAPI",
          geometryGeoJson,
          sourceAuthority,
          sourceTitle,
          sourceUrl,
          ...(sourceIssuedAt
            ? { sourceIssuedAt: new Date(`${sourceIssuedAt}T00:00:00.000Z`) }
            : {}),
          ...(sourceExpiresAt
            ? {
                sourceExpiresAt: new Date(
                  `${sourceExpiresAt}T00:00:00.000Z`,
                ),
              }
            : {}),
        }),
      });
      setMessage("Zona bahaya berhasil dibuat sebagai draft.");
      setName("");
      setSourceAuthority("");
      setSourceTitle("");
      setSourceUrl("");
      setSourceIssuedAt("");
      setSourceExpiresAt("");
      setGeometry("");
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

  async function retireZone(zone: HazardZone) {
    if (!window.confirm(`Pensiunkan zona "${zone.name}"?`)) return;
    setRetiringZoneId(zone.id);
    setZoneActionMessage(undefined);
    setZoneActionError(false);
    try {
      await fetchJson(`/api/v1/hazard-zones/${encodeURIComponent(zone.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "RETIRED" }),
      });
      setZoneActionMessage(`Zona "${zone.name}" berhasil dipensiunkan.`);
      reload();
    } catch (requestError) {
      setZoneActionError(true);
      setZoneActionMessage(
        requestError instanceof Error
          ? requestError.message
          : "Zona gagal dipensiunkan.",
      );
    } finally {
      setRetiringZoneId(undefined);
    }
  }

  async function verifyZone(zone: HazardZone) {
    if (!window.confirm(`Verifikasi GeoJSON zona "${zone.name}"?`)) return;
    setVerifyingZoneId(zone.id);
    setZoneActionMessage(undefined);
    setZoneActionError(false);
    try {
      await fetchJson(
        `/api/v1/hazard-zones/${encodeURIComponent(zone.id)}/verify`,
        { method: "POST" },
      );
      setZoneActionMessage(`Zona "${zone.name}" berhasil diverifikasi.`);
      reload();
    } catch (requestError) {
      setZoneActionError(true);
      setZoneActionMessage(
        requestError instanceof Error
          ? requestError.message
          : "Zona gagal diverifikasi.",
      );
    } finally {
      setVerifyingZoneId(undefined);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Zona Bahaya"
      onBack={onBack}
      headerAction={
        <button
          className="rounded-[12px] bg-[#F5B800] px-[10px] py-1 text-[11px] font-semibold tracking-[0.2px] text-[#172033]"
          onClick={() => setShowCreateForm((open) => !open)}
          type="button"
        >
          {showCreateForm ? "Tutup" : "+ Zona"}
        </button>
      }
      active="peringatan"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="grid gap-3 xl:grid-cols-2">
          <label className="relative block xl:col-span-2">
            <span className="sr-only">Pilih gunung api</span>
            <select
              className="h-[46px] w-full appearance-none rounded-[20px] border border-[#E5E7EB] bg-white px-[17px] pr-12 text-[15px] font-semibold text-[#172033] shadow-[0px_1px_2px_#0000000d]"
              disabled={volcanoes.loading || volcanoCodes.length === 0}
              onChange={(event) => setSelectedVolcano(event.target.value)}
              value={activeVolcano}
            >
              {volcanoCodes.length ? (
                volcanoCodes.map((code) => (
                  <option key={code} value={code}>
                    {volcanoes.data?.volcanoes.find(
                      (volcano) =>
                        volcano.code.toUpperCase() === code.toUpperCase(),
                    )?.name ??
                      `Gunung ${code.toLowerCase().replace(/(^|-)([a-z])/g, (_, separator: string, letter: string) =>
                        `${separator}${letter.toUpperCase()}`,
                      )}`}
                  </option>
                ))
              ) : (
                <option value="">{volcanoLabel}</option>
              )}
            </select>
            <Icon
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#627188]"
              name="chevron-down"
              size={20}
            />
          </label>
          {volcanoes.error && (
            <ErrorState message={volcanoes.error} />
          )}
          {unmappedZones.length > 0 && (
            <div className="rounded-[16px] border border-[#F5B800] bg-[#FFF9E8] p-3 text-[12px] leading-5 text-[#627188]">
              <p>
                {unmappedZones.length} zona memakai kode gunung yang tidak ada
                di daftar MAGMA, sehingga tidak dapat dipetakan atau diverifikasi
                dengan kode tersebut.
              </p>
              {unmappedZones.map((zone) => (
                <div
                  className="mt-2 flex items-center justify-between gap-3"
                  key={zone.id}
                >
                  <p className="font-semibold text-[#172033]">
                    {zone.name} • {zone.volcanoCode}
                  </p>
                  {zone.status !== "RETIRED" && (
                    <button
                      className="shrink-0 rounded-[12px] border border-[#E5E7EB] px-[10px] py-[6px] text-[11px] font-semibold disabled:opacity-60"
                      disabled={retiringZoneId === zone.id}
                      onClick={() => retireZone(zone)}
                      type="button"
                    >
                      {retiringZoneId === zone.id
                        ? "Memproses..."
                        : "Pensiunkan"}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <section
            aria-label={`Peta pratinjau ${volcanoLabel}`}
            className="relative h-[256px] overflow-hidden rounded-[20px] border border-[#E5E7EB] bg-[#F8FAFC] shadow-[0px_1px_2px_#0000000d] xl:aspect-[356/254] xl:h-auto"
          >
            {zoneGeometryPaths.length ? (
              <svg
                aria-label={`Pratinjau geometri GeoJSON untuk ${geometryZones.length} zona`}
                className="h-full w-full"
                role="img"
                viewBox="0 0 356 254"
              >
                <defs>
                  <pattern
                    height="24"
                    id="zone-grid"
                    patternUnits="userSpaceOnUse"
                    width="24"
                  >
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="#E5E7EB"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <rect fill="url(#zone-grid)" height="254" width="356" />
                {zoneGeometryPaths.map((shape) => (
                  <path
                    d={shape.path}
                    fill={shape.fill}
                    fillOpacity="0.35"
                    fillRule="evenodd"
                    key={shape.id}
                    stroke={shape.stroke}
                    strokeLinejoin="round"
                    strokeWidth="2"
                  >
                    <title>{shape.name}</title>
                  </path>
                ))}
              </svg>
            ) : (
              <div className="flex h-full items-center justify-center px-6 text-center text-[12px] text-[#627188]">
                Belum ada geometri zona untuk pratinjau.
              </div>
            )}
            <div className="absolute bottom-3 left-3 rounded-[16px] border border-[#E5E7EB] bg-white/95 px-[13px] py-[7px] text-[11px] font-medium text-[#172033] shadow-sm">
              {selectedZones.length
                ? `GeoJSON API • ${selectedZones.length} zona • pratinjau relatif, bukan skala peta`
                : unmappedZones.length
                  ? `GeoJSON API • ${unmappedZones.length} zona • kode tidak cocok, pratinjau relatif`
                  : "Belum ada GeoJSON zona untuk gunung ini"}
            </div>
          </section>

          <section className="xl:pt-1">
            <h2 className="text-[15px] font-semibold leading-5 text-[#172033]">
              Lapisan Kawasan Rawan Bencana (KRB)
            </h2>
            {zoneActionMessage && (
              <p
                className={`mt-2 text-[12px] ${
                  zoneActionError ? "text-[#DC2626]" : "text-[#627188]"
                }`}
                role={zoneActionError ? "alert" : "status"}
              >
                {zoneActionMessage}
              </p>
            )}
            <div className="mt-2 space-y-2">
              {selectedZones.length ? (
                selectedZones.map((zone) => (
                  <article
                    className="flex items-center justify-between gap-3 rounded-[20px] border border-[#E5E7EB] bg-white p-[17px] shadow-[0px_1px_1px_#0000000d]"
                    key={zone.id}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`size-4 shrink-0 rounded-full ${
                          zone.status === "ACTIVE"
                            ? "bg-[#16A34A]"
                            : zone.status === "DRAFT"
                              ? "bg-[#F5B800]"
                              : "bg-[#94A3B8]"
                        }`}
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-semibold leading-5 text-[#172033]">
                          {zone.name}
                        </h3>
                        <p className="text-[12px] leading-4 text-[#627188]">
                          {zone.status} • {zone.sourceAuthority}
                        </p>
                        <p className="mt-1 truncate text-[11px] leading-4 text-[#627188]">
                          {zone.sourceTitle}
                          {zone.sourceIssuedAt &&
                            ` • Terbit ${new Date(zone.sourceIssuedAt).toLocaleDateString("id-ID")}`}
                          {zone.sourceExpiresAt &&
                            ` • Berlaku sampai ${new Date(zone.sourceExpiresAt).toLocaleDateString("id-ID")}`}
                        </p>
                        <a
                          className="mt-1 inline-block text-[11px] font-semibold text-[#2563EB] underline"
                          href={zone.sourceUrl}
                          rel="noreferrer"
                          target="_blank"
                        >
                          Buka sumber resmi
                        </a>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {zone.status === "DRAFT" && (
                        <button
                          className="rounded-[12px] bg-[#F5B800] px-[10px] py-[7px] text-[11px] font-semibold text-[#172033] disabled:opacity-60"
                          disabled={verifyingZoneId === zone.id}
                          onClick={() => verifyZone(zone)}
                          type="button"
                        >
                          {verifyingZoneId === zone.id
                            ? "Memproses..."
                            : "Verifikasi"}
                        </button>
                      )}
                      {zone.status !== "RETIRED" && (
                        <button
                          className="rounded-[12px] border border-[#E5E7EB] px-[10px] py-[7px] text-[11px] font-semibold text-[#627188] disabled:opacity-60"
                          disabled={retiringZoneId === zone.id}
                          onClick={() => retireZone(zone)}
                          type="button"
                        >
                          {retiringZoneId === zone.id
                            ? "Memproses..."
                            : "Pensiunkan"}
                        </button>
                      )}
                    </div>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada zona bahaya untuk gunung ini." />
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
  const distributions = useApiData<{ distributions: AidDistribution[] }>(
    "/api/v1/aid-distributions",
  );
  const [item, setItem] = useState("Masker N95");
  const [quantity, setQuantity] = useState("100");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();
  const [needActionMessage, setNeedActionMessage] = useState<string>();
  const [needActionError, setNeedActionError] = useState(false);
  const [updatingNeedId, setUpdatingNeedId] = useState<string>();
  const [editingNeed, setEditingNeed] = useState<AidNeed | null>(null);
  const [editingNeedDescription, setEditingNeedDescription] = useState("");
  const [editingNeedPriority, setEditingNeedPriority] =
    useState<AidNeed["priority"]>("MEDIUM");
  const [savingNeed, setSavingNeed] = useState(false);
  const [showNeedForm, setShowNeedForm] = useState(false);
  const [selectedDistributionNeed, setSelectedDistributionNeed] =
    useState<string>();
  const [distributionQuantity, setDistributionQuantity] = useState("1");
  const [distributionRecipient, setDistributionRecipient] = useState("");
  const [distributionSubmitting, setDistributionSubmitting] = useState(false);
  const [distributionMessage, setDistributionMessage] = useState<string>();
  const [distributionStatusMessage, setDistributionStatusMessage] =
    useState<string>();
  const [updatingDistributionId, setUpdatingDistributionId] =
    useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((latitude.trim() === "") !== (longitude.trim() === "")) {
      setMessage("Latitude dan longitude harus diisi bersama.");
      return;
    }
    if (
      (latitude.trim() &&
        (!Number.isFinite(Number(latitude)) ||
          Number(latitude) < -90 ||
          Number(latitude) > 90)) ||
      (longitude.trim() &&
        (!Number.isFinite(Number(longitude)) ||
          Number(longitude) < -180 ||
          Number(longitude) > 180))
    ) {
      setMessage("Koordinat berada di luar rentang yang diizinkan.");
      return;
    }
    setSubmitting(true);
    setMessage(undefined);
    try {
      await fetchJson("/api/v1/aid-needs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item,
          quantity: Number(quantity),
          unit: "paket",
          priority: "HIGH",
        }),
      });
      setMessage("Kebutuhan bantuan berhasil dibuat.");
      setItem("");
      setQuantity("");
      setUnit("");
      setDescription("");
      setDistrict("");
      setLatitude("");
      setLongitude("");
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

  async function submitDistribution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const need = needs.data?.needs.find(
      (candidate) => candidate.id === selectedDistributionNeed,
    );
    if (!need) {
      setDistributionMessage("Pilih kebutuhan yang akan disalurkan.");
      return;
    }
    const remainingQuantity = Math.max(
      0,
      need.quantity - need.allocated - need.fulfilled,
    );
    const requestedQuantity = Number(distributionQuantity);
    if (
      !Number.isInteger(requestedQuantity) ||
      requestedQuantity < 1 ||
      requestedQuantity > remainingQuantity
    ) {
      setDistributionMessage(
        remainingQuantity > 0
          ? `Jumlah maksimal yang dapat disalurkan: ${formatCount(remainingQuantity)} ${need.unit}.`
          : "Tidak ada sisa kebutuhan yang dapat disalurkan.",
      );
      return;
    }

    setDistributionSubmitting(true);
    setDistributionMessage(undefined);
    try {
      await fetchJson("/api/v1/aid-distributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          needId: need.id,
          quantity: Number(distributionQuantity),
          ...(distributionRecipient.trim()
            ? { recipient: distributionRecipient.trim() }
            : {}),
        }),
      });
      setDistributionMessage("Penyaluran berhasil diproses.");
      setSelectedDistributionNeed(undefined);
      setDistributionRecipient("");
      needs.reload();
      distributions.reload();
    } catch (requestError) {
      setDistributionMessage(
        requestError instanceof Error
          ? requestError.message
          : "Penyaluran gagal diproses.",
      );
    } finally {
      setDistributionSubmitting(false);
    }
  }

  async function reviewNeed(
    need: AidNeed,
    status: "APPROVED" | "REJECTED" | "OPEN",
  ) {
    if (
      status === "REJECTED" &&
      !window.confirm(`Tolak kebutuhan "${need.item}"?`)
    ) {
      return;
    }
    setUpdatingNeedId(need.id);
    setNeedActionMessage(undefined);
    setNeedActionError(false);
    try {
      await fetchJson(`/api/v1/aid-needs/${encodeURIComponent(need.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setNeedActionMessage(
        status === "APPROVED"
          ? "Kebutuhan berhasil disetujui."
          : status === "REJECTED"
            ? "Kebutuhan ditolak."
            : "Kebutuhan dibuka kembali.",
      );
      needs.reload();
    } catch (requestError) {
      setNeedActionError(true);
      setNeedActionMessage(
        requestError instanceof Error
          ? requestError.message
          : "Status kebutuhan gagal diperbarui.",
      );
    } finally {
      setUpdatingNeedId(undefined);
    }
  }

  async function saveNeedDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingNeed) return;
    setSavingNeed(true);
    setNeedActionMessage(undefined);
    setNeedActionError(false);
    try {
      await fetchJson(
        `/api/v1/aid-needs/${encodeURIComponent(editingNeed.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: editingNeedDescription,
            priority: editingNeedPriority,
          }),
        },
      );
      setNeedActionMessage("Detail kebutuhan berhasil diperbarui.");
      setEditingNeed(null);
      needs.reload();
    } catch (requestError) {
      setNeedActionError(true);
      setNeedActionMessage(
        requestError instanceof Error
          ? requestError.message
          : "Detail kebutuhan gagal diperbarui.",
      );
    } finally {
      setSavingNeed(false);
    }
  }

  async function advanceDistribution(
    distribution: AidDistribution,
    status: "DISPATCHED" | "DELIVERED" | "RECEIVED",
  ) {
    setUpdatingDistributionId(distribution.id);
    setDistributionStatusMessage(undefined);
    try {
      await fetchJson(
        `/api/v1/aid-distributions/${encodeURIComponent(distribution.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      setDistributionStatusMessage("Status penyaluran berhasil diperbarui.");
      needs.reload();
      distributions.reload();
    } catch (requestError) {
      setDistributionStatusMessage(
        requestError instanceof Error
          ? requestError.message
          : "Status penyaluran gagal diperbarui.",
      );
    } finally {
      setUpdatingDistributionId(undefined);
    }
  }

  async function cancelDistribution(distribution: AidDistribution) {
    if (
      !window.confirm(
        `Batalkan distribusi ${formatCount(distribution.quantity)} unit ini?`,
      )
    ) {
      return;
    }
    setUpdatingDistributionId(distribution.id);
    setDistributionStatusMessage(undefined);
    try {
      await fetchJson(
        `/api/v1/aid-distributions/${encodeURIComponent(distribution.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "CANCELLED" }),
        },
      );
      setDistributionStatusMessage("Distribusi berhasil dibatalkan.");
      needs.reload();
      distributions.reload();
    } catch (requestError) {
      setDistributionStatusMessage(
        requestError instanceof Error
          ? requestError.message
          : "Distribusi gagal dibatalkan.",
      );
    } finally {
      setUpdatingDistributionId(undefined);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Bantuan"
      onBack={onBack}
      subtitle="Inventaris Gudang & Penyaluran Posko"
      hideBackButton
      alignTitleLeft
      headerAction={
        <button
          className="rounded-[16px] bg-[#F5B800] px-3 py-[6px] text-[11px] font-semibold tracking-[0.2px] text-[#172033] shadow-[0px_1px_1px_#0000000d]"
          onClick={() => onOpenFeature("cakupan")}
          type="button"
        >
          Peta Cakupan
        </button>
      }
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
          <p className="rounded-[16px] border border-[#E5E7EB] bg-white px-4 py-3 text-[12px] leading-5 text-[#627188]">
            Inventaris stok gudang belum tersedia di API backend. Data yang
            ditampilkan di halaman ini berasal dari kebutuhan dan distribusi
            bantuan.
          </p>

          <section>
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Permintaan Bantuan
            </h2>
            {needActionMessage && (
              <p
                className={`mt-2 text-[12px] ${
                  needActionError ? "text-[#DC2626]" : "text-[#627188]"
                }`}
                role={needActionError ? "alert" : "status"}
              >
                {needActionMessage}
              </p>
            )}
            <div className="mt-2 space-y-2">
              {needs.data?.needs?.length ? (
                needs.data.needs.map((need) => {
                  const remainingQuantity = Math.max(
                    0,
                    need.quantity - need.allocated - need.fulfilled,
                  );
                  const canDistribute =
                    remainingQuantity > 0 &&
                    (need.status === "APPROVED" ||
                      need.status === "PARTIALLY_FULFILLED");
                  const canEditNeed =
                    need.allocated === 0 && need.fulfilled === 0;
                  return (
                  <article
                    className="rounded-[20px] border border-[#E5E7EB] bg-white p-4 shadow-[0px_1px_1px_#0000000d]"
                    key={need.id}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold leading-5 text-[#172033]">
                          {need.district ?? need.item}
                        </h3>
                        <p className="mt-1 text-[12px] leading-4 text-[#627188]">
                          Kebutuhan: {formatCount(need.quantity)} {need.unit}
                          {need.description && ` • ${need.description}`}
                        </p>
                        <p className="mt-1 text-[11px] text-[#627188]">
                          Prioritas {aidPriorityLabel[need.priority]} •
                          Dialokasikan {formatCount(need.allocated)} •
                          Terpenuhi {formatCount(need.fulfilled)}
                        </p>
                      </div>
                      <span className={`max-w-[108px] shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold leading-[14px] ${aidBadgeClass(need.status)}`}>
                        {aidStatusLabel[need.status] ?? need.status}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {need.status === "OPEN" && (
                        <>
                          <button
                            className="rounded-[12px] bg-[#DCFCE7] px-3 py-2 text-[11px] font-semibold text-[#166534] disabled:opacity-60"
                            disabled={updatingNeedId === need.id}
                            onClick={() => reviewNeed(need, "APPROVED")}
                            type="button"
                          >
                            Setujui
                          </button>
                          <button
                            className="rounded-[12px] bg-[#FEE2E2] px-3 py-2 text-[11px] font-semibold text-[#DC2626] disabled:opacity-60"
                            disabled={updatingNeedId === need.id}
                            onClick={() => reviewNeed(need, "REJECTED")}
                            type="button"
                          >
                            Tolak
                          </button>
                        </>
                      )}
                      {need.status === "REJECTED" && canEditNeed && (
                        <button
                          className="rounded-[12px] border border-[#E5E7EB] px-3 py-2 text-[11px] font-semibold text-[#627188] disabled:opacity-60"
                          disabled={updatingNeedId === need.id}
                          onClick={() => reviewNeed(need, "OPEN")}
                          type="button"
                        >
                          Buka kembali
                        </button>
                      )}
                      {canEditNeed && need.status !== "FULFILLED" && (
                        <button
                          className="rounded-[12px] border border-[#E5E7EB] px-3 py-2 text-[11px] font-semibold text-[#627188]"
                          onClick={() => {
                            setEditingNeed((current) =>
                              current?.id === need.id ? null : need,
                            );
                            setEditingNeedDescription(need.description ?? "");
                            setEditingNeedPriority(need.priority);
                          }}
                          type="button"
                        >
                          {editingNeed?.id === need.id
                            ? "Tutup edit"
                            : "Edit kebutuhan"}
                        </button>
                      )}
                      {canDistribute && (
                        <button
                          className="rounded-[12px] bg-[#F5B800] px-3 py-2 text-[11px] font-semibold text-[#172033]"
                          onClick={() => {
                            setSelectedDistributionNeed((current) =>
                              current === need.id ? undefined : need.id,
                            );
                            setDistributionQuantity(
                              String(Math.max(1, remainingQuantity)),
                            );
                            setDistributionMessage(undefined);
                          }}
                          type="button"
                        >
                          {selectedDistributionNeed === need.id
                            ? "Tutup alokasi"
                            : "Buat alokasi"}
                        </button>
                      )}
                    </div>
                    {editingNeed?.id === need.id && (
                      <form
                        className="mt-3 space-y-3 rounded-[16px] bg-[#F8FAFC] p-3"
                        onSubmit={saveNeedDetails}
                      >
                        <label className="block text-[12px] font-semibold text-[#172033]">
                          Deskripsi
                          <textarea
                            className="mt-1 min-h-[72px] w-full rounded-[12px] border border-[#E5E7EB] bg-white p-3 text-[13px]"
                            maxLength={3000}
                            onChange={(event) =>
                              setEditingNeedDescription(event.target.value)
                            }
                            value={editingNeedDescription}
                          />
                        </label>
                        <label className="block text-[12px] font-semibold text-[#172033]">
                          Prioritas
                          <select
                            className="mt-1 h-10 w-full rounded-[12px] border border-[#E5E7EB] bg-white px-3 text-[13px]"
                            onChange={(event) =>
                              setEditingNeedPriority(
                                event.target.value as AidNeed["priority"],
                              )
                            }
                            value={editingNeedPriority}
                          >
                            <option value="LOW">Rendah</option>
                            <option value="MEDIUM">Sedang</option>
                            <option value="HIGH">Tinggi</option>
                            <option value="URGENT">Darurat</option>
                          </select>
                        </label>
                        <button
                          className="h-10 w-full rounded-[12px] bg-[#172033] text-[12px] font-semibold text-white disabled:opacity-60"
                          disabled={savingNeed}
                          type="submit"
                        >
                          {savingNeed ? "Menyimpan..." : "Simpan kebutuhan"}
                        </button>
                      </form>
                    )}
                    {remainingQuantity === 0 && (
                      <p className="mt-2 text-[11px] leading-4 text-[#627188]">
                        Tidak ada sisa kebutuhan yang dapat disalurkan.
                      </p>
                    )}
                    {remainingQuantity > 0 &&
                      need.status === "OPEN" && (
                        <p className="mt-2 text-[11px] leading-4 text-[#627188]">
                          Setujui permintaan terlebih dahulu sebelum membuat alokasi.
                        </p>
                      )}
                    {selectedDistributionNeed === need.id && (
                      <form
                        className="mt-3 space-y-3 rounded-[16px] bg-[#F8FAFC] p-3"
                        onSubmit={submitDistribution}
                      >
                        <label className="block text-[12px] font-semibold text-[#172033]">
                          Jumlah penyaluran
                          <input
                            className="mt-1 h-10 w-full rounded-[12px] border border-[#E5E7EB] bg-white px-3 text-[14px]"
                            max={remainingQuantity}
                            min="1"
                            onChange={(event) =>
                              setDistributionQuantity(event.target.value)
                            }
                            required
                            type="number"
                            value={distributionQuantity}
                          />
                        </label>
                        <label className="block text-[12px] font-semibold text-[#172033]">
                          Posko penerima (opsional)
                          <input
                            className="mt-1 h-10 w-full rounded-[12px] border border-[#E5E7EB] bg-white px-3 text-[14px]"
                            maxLength={160}
                            onChange={(event) =>
                              setDistributionRecipient(event.target.value)
                            }
                            value={distributionRecipient}
                          />
                        </label>
                        {distributionMessage && (
                          <p className="text-[12px] text-[#627188]" role="status">
                            {distributionMessage}
                          </p>
                        )}
                        <button
                          className="h-10 w-full rounded-[12px] bg-[#172033] text-[12px] font-semibold text-white disabled:opacity-60"
                          disabled={distributionSubmitting}
                          type="submit"
                        >
                          {distributionSubmitting
                            ? "Memproses..."
                            : "Konfirmasi Penyaluran"}
                        </button>
                      </form>
                    )}
                  </article>
                  );
                })
              ) : (
                <EmptyState message="Belum ada kebutuhan bantuan." />
              )}
            </div>
          </section>

          <section>
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Riwayat Penyaluran Terbaru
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
  const { data, loading, error } = useApiData<{
    coverage: Array<{
      district: string | null;
      needs: number;
      requested: number;
      allocated: number;
      fulfilled: number;
      remaining: number;
    }>;
  }>("/api/v1/agency/aid-coverage");
  const needs = useApiData<{ needs: AidNeed[] }>("/api/v1/aid-needs");
  const coverageRows = data?.coverage ?? [];
  const totals = coverageRows.reduce(
    (result, row) => ({
      requested: result.requested + row.requested,
      allocated: result.allocated + row.allocated,
      fulfilled: result.fulfilled + row.fulfilled,
      remaining: result.remaining + row.remaining,
    }),
    { requested: 0, allocated: 0, fulfilled: 0, remaining: 0 },
  );
  const completion =
    totals.requested > 0
      ? Math.min(100, Math.round((totals.fulfilled / totals.requested) * 100))
      : null;
  const needItems = needs.data?.needs ?? [];
  const needMapPoints = getAidNeedMapPoints(needItems);
  const units = Array.from(new Set(needItems.map((need) => need.unit)));
  const totalUnit = units.length === 1 ? units[0] : "unit";
  const statusSummary = [
    { status: "FULFILLED", label: "Terpenuhi", color: "bg-[#16A34A]" },
    {
      status: "PARTIALLY_FULFILLED",
      label: "Sebagian",
      color: "bg-[#F5B800]",
    },
    { status: "APPROVED", label: "Disetujui", color: "bg-[#2563EB]" },
    { status: "OPEN", label: "Butuh tambahan", color: "bg-[#EA580C]" },
    { status: "REJECTED", label: "Ditolak", color: "bg-[#DC2626]" },
  ];

  return (
    <AgencyPageShell
      title="Cakupan Bantuan"
      onBack={onBack}
      active="logistik"
      onNavigate={onNavigate}
    >
      {(loading || needs.loading) && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && !needs.loading && (
        <div className="grid gap-3 xl:grid-cols-2">
          {(error || needs.error) && (
            <ErrorState message={error ?? needs.error ?? "Data gagal dimuat."} />
          )}
          {totals.remaining < 0 && (
            <p className="rounded-[16px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[12px] leading-5 text-[#B91C1C] xl:col-span-2">
              Data BE menunjukkan jumlah alokasi dan pemenuhan melebihi
              kebutuhan. Periksa data bantuan sebelum membuat distribusi baru.
            </p>
          )}
          <section className="relative h-[240px] overflow-hidden rounded-[20px] border border-[#E5E7EB] bg-[#F8FAFC] shadow-[0px_1px_2px_#0000000d] xl:aspect-[358/240] xl:h-auto">
            {needMapPoints.length ? (
              <svg
                aria-label={`Pratinjau koordinat ${needMapPoints.length} kebutuhan bantuan`}
                className="h-full w-full"
                role="img"
                viewBox="0 0 358 240"
              >
                <defs>
                  <pattern
                    height="24"
                    id="aid-needs-grid"
                    patternUnits="userSpaceOnUse"
                    width="24"
                  >
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="#E5E7EB"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <rect fill="url(#aid-needs-grid)" height="240" width="358" />
                {needMapPoints.map((point) => (
                  <circle
                    cx={point.x}
                    cy={point.y}
                    fill={
                      point.status === "FULFILLED"
                        ? "#16A34A"
                        : point.status === "REJECTED"
                          ? "#DC2626"
                          : point.status === "APPROVED"
                            ? "#2563EB"
                            : "#F5B800"
                    }
                    key={point.id}
                    r="7"
                    stroke="white"
                    strokeWidth="2"
                  >
                    <title>{point.item}</title>
                  </circle>
                ))}
              </svg>
            ) : (
              <div className="flex h-full items-center justify-center px-6 text-center text-[12px] text-[#627188]">
                Data API belum memiliki koordinat kebutuhan untuk ditampilkan.
              </div>
            )}
            <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-[10px] font-semibold text-[#627188] shadow-sm">
              Pratinjau relatif dari koordinat API, bukan peta berskala
            </span>
            <div className="absolute inset-x-[10px] bottom-[10px] grid grid-cols-2 gap-x-1 gap-y-1 rounded-[16px] border border-[#E5E7EB] bg-white/95 p-[9px] shadow-[0px_1px_2px_#0000000d]">
              {statusSummary.map((summary) => {
                const count = needItems.filter(
                  (need) => need.status === summary.status,
                ).length;
                if (summary.status === "REJECTED" && count === 0) return null;
                return (
                  <div
                    className="flex items-center gap-1 text-[11px] font-semibold leading-[16px] text-[#172033]"
                    key={summary.status}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-[10px] shrink-0 rounded-full ${summary.color}`}
                    />
                    <span>
                      {summary.label} ({count})
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-[17px] shadow-[0px_1px_1px_#0000000d]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[12px] leading-4 text-[#627188]">
                  Persentase Cakupan Nasional/Wilayah
                </p>
                <h2 className="text-[20px] font-bold leading-[26px] tracking-[-0.2px] text-[#172033]">
                  {completion === null
                    ? "Belum tersedia"
                    : `${completion}% Terpenuhi`}
                </h2>
              </div>
              <span className="shrink-0 rounded-full bg-[#FFF3C4] px-[10px] py-1 text-[11px] font-semibold text-[#172033]">
                {needs.loading ? "…" : `${needItems.length} Kebutuhan`}
              </span>
            </div>
            <div
              aria-label={
                completion === null
                  ? "Cakupan belum tersedia"
                  : `Cakupan ${completion}%`
              }
              className="mt-3 h-3 overflow-hidden rounded-full bg-[#F1F5F9]"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={completion ?? 0}
            >
              <div
                className="h-full rounded-full bg-[#F5B800]"
                style={{ width: `${completion ?? 0}%` }}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-y-3 border-t border-[#E5E7EB] pt-2 sm:grid-cols-4">
              <div>
                <p className="text-[12px] leading-4 text-[#627188]">
                  Total Kebutuhan
                </p>
                <p className="text-[15px] font-semibold leading-5 text-[#172033]">
                  {formatCount(totals.requested)} {totalUnit}
                </p>
              </div>
              <div>
                <p className="text-[12px] leading-4 text-[#627188]">
                  Total Tersalurkan
                </p>
                <p className="text-[15px] font-semibold leading-5 text-[#166534]">
                  {formatCount(totals.fulfilled)} {totalUnit}
                </p>
              </div>
              <div>
                <p className="text-[12px] leading-4 text-[#627188]">
                  Total Dialokasikan
                </p>
                <p className="text-[15px] font-semibold leading-5 text-[#1E40AF]">
                  {formatCount(totals.allocated)} {totalUnit}
                </p>
              </div>
              <div>
                <p className="text-[12px] leading-4 text-[#627188]">
                  Sisa dari API
                </p>
                <p
                  className={`text-[15px] font-semibold leading-5 ${
                    totals.remaining < 0 ? "text-[#DC2626]" : "text-[#172033]"
                  }`}
                >
                  {formatCount(totals.remaining)} {totalUnit}
                </p>
              </div>
            </div>
          </section>

          <section className="xl:col-span-2">
            <h2 className="text-[15px] font-semibold leading-5 text-[#172033]">
              Posko Prioritas Penyaluran
            </h2>
            <div className="mt-2 space-y-2">
              {needItems.length ? (
                needItems.map((need) => (
                  <article
                    className="rounded-[20px] border border-[#E5E7EB] bg-white p-[14px] shadow-[0px_1px_1px_#0000000d]"
                    key={need.id}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-semibold leading-5 text-[#172033]">
                          {need.district ?? "Wilayah belum ditentukan"}
                        </h3>
                        <p className="text-[12px] leading-4 text-[#627188]">
                          {need.item} • {formatCount(need.quantity)} {need.unit}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${aidBadgeClass(need.status)}`}>
                        {aidStatusLabel[need.status] ?? need.status}
                      </span>
                    </div>
                  </article>
                ))
              ) : (
                <EmptyState message="Belum ada kebutuhan yang diprioritaskan." />
              )}
            </div>
          </section>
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
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] =
    useState<RecoveryProject | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] =
    useState<RecoveryProject["type"]>("REHABILITATION");
  const [status, setStatus] =
    useState<RecoveryProject["status"]>("PLANNED");
  const [progress, setProgress] = useState("0");
  const [district, setDistrict] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [targetAt, setTargetAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();
  const [messageIsError, setMessageIsError] = useState(false);

  function openProjectForm(project?: RecoveryProject) {
    setEditingProject(project ?? null);
    setTitle(project?.title ?? "");
    setDescription(project?.description ?? "");
    setType(project?.type ?? "REHABILITATION");
    setStatus(project?.status ?? "PLANNED");
    setProgress(String(project?.progress ?? 0));
    setDistrict(project?.district ?? "");
    setLatitude(project?.latitude == null ? "" : String(project.latitude));
    setLongitude(project?.longitude == null ? "" : String(project.longitude));
    setStartsAt(project?.startsAt?.slice(0, 10) ?? "");
    setTargetAt(project?.targetAt?.slice(0, 10) ?? "");
    setMessage(undefined);
    setMessageIsError(false);
    setShowForm(true);
  }

  async function saveProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((latitude.trim() === "") !== (longitude.trim() === "")) {
      setMessageIsError(true);
      setMessage("Latitude dan longitude harus diisi bersama.");
      return;
    }
    if (
      (latitude.trim() &&
        (!Number.isFinite(Number(latitude)) ||
          Number(latitude) < -90 ||
          Number(latitude) > 90)) ||
      (longitude.trim() &&
        (!Number.isFinite(Number(longitude)) ||
          Number(longitude) < -180 ||
          Number(longitude) > 180))
    ) {
      setMessageIsError(true);
      setMessage("Koordinat berada di luar rentang yang diizinkan.");
      return;
    }
    if (startsAt && targetAt && targetAt < startsAt) {
      setMessageIsError(true);
      setMessage("Tanggal target tidak boleh sebelum tanggal mulai.");
      return;
    }
    setSubmitting(true);
    setMessage(undefined);
    setMessageIsError(false);
    try {
      await fetchJson(
        editingProject
          ? `/api/v1/recovery-projects/${encodeURIComponent(editingProject.id)}`
          : "/api/v1/recovery-projects",
        {
          method: editingProject ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            description,
            type,
            status,
            progress: Number(progress),
            ...(district.trim() ? { district: district.trim() } : {}),
            ...(latitude.trim() && longitude.trim()
              ? {
                  latitude: Number(latitude),
                  longitude: Number(longitude),
                }
              : {}),
            ...(startsAt
              ? { startsAt: new Date(`${startsAt}T00:00:00.000Z`) }
              : {}),
            ...(targetAt
              ? { targetAt: new Date(`${targetAt}T00:00:00.000Z`) }
              : {}),
          }),
        },
      );
      setMessage(
        editingProject
          ? "Program pemulihan berhasil diperbarui."
          : "Program pemulihan berhasil dibuat.",
      );
      setShowForm(false);
      setEditingProject(null);
      reload();
    } catch (requestError) {
      setMessageIsError(true);
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Program pemulihan gagal disimpan.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Pemulihan"
      onBack={onBack}
      headerAction={
        <button
          className="rounded-[12px] bg-[#F5B800] px-[10px] py-1 text-[11px] font-semibold tracking-[0.2px] text-[#172033]"
          onClick={() =>
            showForm ? setShowForm(false) : openProjectForm()
          }
          type="button"
        >
          {showForm ? "Tutup" : "+ Program"}
        </button>
      }
      active="logistik"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-4">
          {message && (
            <p
              className={`rounded-[12px] px-3 py-2 text-[12px] ${
                messageIsError
                  ? "bg-[#FEE2E2] text-[#DC2626]"
                  : "bg-[#DCFCE7] text-[#166534]"
              }`}
              role={messageIsError ? "alert" : "status"}
            >
              {message}
            </p>
          )}
          {showForm && (
            <form
              className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
              onSubmit={saveProject}
            >
              <h2 className="text-[15px] font-semibold text-[#172033]">
                {editingProject ? "Perbarui Program" : "Tambah Program Pemulihan"}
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
                Deskripsi
                <textarea
                  className="mt-2 min-h-[96px] w-full resize-y rounded-[12px] border border-[#E5E7EB] p-3 text-[14px]"
                  onChange={(event) => setDescription(event.target.value)}
                  required
                  value={description}
                />
              </label>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Kategori
                  <select
                    className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] bg-white px-3 text-[14px]"
                    onChange={(event) =>
                      setType(event.target.value as RecoveryProject["type"])
                    }
                    value={type}
                  >
                    {recoverySections.map((section) => (
                      <option key={section.type} value={section.type}>
                        {section.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Status
                  <select
                    className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] bg-white px-3 text-[14px]"
                    onChange={(event) => {
                      const nextStatus = event.target.value as RecoveryProject["status"];
                      setStatus(nextStatus);
                      if (nextStatus === "COMPLETED") setProgress("100");
                    }}
                    value={status}
                  >
                    {Object.entries(recoveryStatusLabel).map(
                      ([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Progres (%)
                  <input
                    className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                    max="100"
                    min="0"
                    onChange={(event) => {
                      setProgress(event.target.value);
                      if (Number(event.target.value) === 100) {
                        setStatus("COMPLETED");
                      } else if (status === "COMPLETED") {
                        setStatus("IN_PROGRESS");
                      }
                    }}
                    required
                    type="number"
                    value={progress}
                  />
                </label>
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Kabupaten/kota
                  <input
                    className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                    onChange={(event) => setDistrict(event.target.value)}
                    value={district}
                  />
                </label>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Tanggal mulai (opsional)
                  <input
                    className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                    onChange={(event) => setStartsAt(event.target.value)}
                    type="date"
                    value={startsAt}
                  />
                </label>
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Target selesai (opsional)
                  <input
                    className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                    onChange={(event) => setTargetAt(event.target.value)}
                    type="date"
                    value={targetAt}
                  />
                </label>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Latitude (opsional)
                  <input
                    className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                    max="90"
                    min="-90"
                    onChange={(event) => setLatitude(event.target.value)}
                    step="any"
                    type="number"
                    value={latitude}
                  />
                </label>
                <label className="block text-[12px] font-semibold text-[#172033]">
                  Longitude (opsional)
                  <input
                    className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                    max="180"
                    min="-180"
                    onChange={(event) => setLongitude(event.target.value)}
                    step="any"
                    type="number"
                    value={longitude}
                  />
                </label>
              </div>
              {editingProject && (
                <p className="mt-2 text-[11px] leading-4 text-[#627188]">
                  Field tanggal/koordinat yang dikosongkan saat edit tidak
                  menghapus nilai lama karena API belum mendukung penghapusan
                  nilai nullable.
                </p>
              )}
              <button
                className="mt-4 h-[44px] w-full rounded-[16px] bg-[#F5B800] text-[13px] font-semibold text-[#172033] disabled:opacity-60"
                disabled={submitting}
                type="submit"
              >
                {submitting ? "Menyimpan..." : "Simpan Program"}
              </button>
            </form>
          )}
          <div className="grid gap-4 xl:grid-cols-3">
          {recoverySections.map((section) => {
            const projects =
              data?.projects.filter((project) => project.type === section.type) ??
              [];
            const activeProjects = projects.filter(
              (project) => project.status === "IN_PROGRESS",
            );
            const progress = projects.length
              ? Math.round(
                  projects.reduce((total, project) => total + project.progress, 0) /
                    projects.length,
                )
              : null;

            return (
              <article
                className="flex flex-col gap-3 rounded-[20px] border border-[#E5E7EB] bg-white p-[17px] shadow-[0px_1px_1px_#0000000d]"
                key={section.type}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-[16px] ${section.iconBackground}`}
                    >
                      <Image
                        alt=""
                        height={18}
                        src={section.icon}
                        width={18}
                      />
                    </span>
                    <h2 className="text-[15px] font-semibold text-[#172033]">
                      {section.label}
                    </h2>
                  </div>
                  {section.type === "PSYCHOSOCIAL" ? (
                    <span className="shrink-0 rounded-full bg-[#DCFCE7] px-2 py-[2px] text-[11px] font-semibold tracking-[0.2px] text-[#166534]">
                      {activeProjects.length
                        ? `${activeProjects.length} Program Aktif`
                        : "Belum tersedia"}
                    </span>
                  ) : (
                    <span
                      className={`shrink-0 text-[11px] font-semibold tracking-[0.2px] ${
                        section.type === "RECONSTRUCTION"
                          ? "text-[#1E40AF]"
                          : "text-[#172033]"
                      }`}
                    >
                      {progress === null
                        ? "Belum tersedia"
                        : `${progress}% ${
                            progress === 100 ? "Selesai" : "Progres"
                          }`}
                    </span>
                  )}
                </div>
                <div
                  aria-label={
                    progress === null
                      ? `${section.label}: progres belum tersedia`
                      : `${section.label}: ${progress}%`
                  }
                  className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9]"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress ?? 0}
                >
                  <div
                    className={`h-full rounded-full ${section.progressColor}`}
                    style={{ width: `${progress ?? 0}%` }}
                  />
                </div>
                {projects.length ? (
                  <div
                    className={`space-y-2 text-[12px] leading-4 text-[#627188] ${
                      section.type === "RECONSTRUCTION"
                        ? "rounded-[16px] bg-[#F8FAFC] p-3"
                        : ""
                    }`}
                  >
                    {projects.map((project) => (
                      <div
                        className="rounded-[12px] border border-[#E5E7EB] p-3"
                        key={project.id}
                      >
                        <p>
                          <span className="font-bold text-[#172033]">
                            {project.title}:
                          </span>{" "}
                          {project.description}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <p className="text-[11px]">
                            {recoveryStatusLabel[project.status]} •{" "}
                            {project.progress}%
                            {project.district && ` • ${project.district}`}
                          </p>
                          <button
                            className="shrink-0 text-[11px] font-semibold text-[#172033] underline decoration-[#F5B800] underline-offset-2"
                            onClick={() => openProjectForm(project)}
                            type="button"
                          >
                            Edit
                          </button>
                        </div>
                        {(project.startsAt ||
                          project.targetAt ||
                          (project.latitude != null &&
                            project.longitude != null)) && (
                          <p className="mt-1 text-[11px] text-[#627188]">
                            {project.startsAt &&
                              `Mulai ${new Date(project.startsAt).toLocaleDateString("id-ID")}`}
                            {project.startsAt && project.targetAt && " • "}
                            {project.targetAt &&
                              `Target ${new Date(project.targetAt).toLocaleDateString("id-ID")}`}
                            {project.latitude != null &&
                              project.longitude != null &&
                              ` • ${project.latitude}, ${project.longitude}`}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] leading-4 text-[#627188]">
                    Belum ada program pemulihan pada kategori ini.
                  </p>
                )}
              </article>
            );
          })}
        </div>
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
  const [title, setTitle] = useState("Panduan Isi Tas Siaga");
  const [category, setCategory] = useState("Kesiapsiagaan");
  const [content, setContent] = useState(
    "Siapkan air minum, makanan tahan lama, masker N95, senter, P3K, dan dokumen penting.",
  );
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();
  const [showForm, setShowForm] = useState(false);
  const [editingArticle, setEditingArticle] =
    useState<EducationArticle | null>(null);

  function startNewArticle() {
    setEditingArticle(null);
    setTitle("");
    setCategory("");
    setContent("");
    setSourceUrl("");
    setMessage(undefined);
    setShowForm(true);
  }

  function startEditingArticle(article: EducationArticle) {
    setEditingArticle(article);
    setTitle(article.title);
    setCategory(article.category);
    setContent(article.content);
    setSourceUrl(article.sourceUrl ?? "");
    setMessage(undefined);
    setShowForm(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(undefined);
    try {
      await fetchJson(
        editingArticle
          ? `/api/v1/education/${encodeURIComponent(editingArticle.id)}`
          : "/api/v1/education",
        {
        method: editingArticle ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category,
          content,
          ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
          published: true,
        }),
        },
      );
      setMessage(
        editingArticle
          ? "Artikel berhasil diperbarui."
          : "Artikel berhasil dibuat dan diterbitkan.",
      );
      setShowForm(false);
      setEditingArticle(null);
      reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Artikel gagal disimpan.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AgencyPageShell
      title="Manajemen Edukasi"
      onBack={onBack}
      headerAction={
        <button
          className="rounded-[12px] bg-[#F5B800] px-[10px] py-1 text-[11px] font-semibold tracking-[0.2px] text-[#172033]"
          onClick={startNewArticle}
          type="button"
        >
          + Artikel
        </button>
      }
      active="analitik"
      onNavigate={onNavigate}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-3">
          <button
            className="flex h-[54px] w-full items-center justify-center gap-2 rounded-[20px] bg-[#F5B800] px-5 text-[16px] text-[#172033] shadow-[0px_1px_1px_#0000000d]"
            onClick={startNewArticle}
            type="button"
          >
            <Image
              alt=""
              height={20}
              src="/kentong/figma-education-create.svg"
              width={20}
            />
            Buat Artikel & Panduan Baru
          </button>
          {message && (
            <p
              className={`rounded-[12px] px-3 py-2 text-[12px] ${
                message.includes("berhasil")
                  ? "bg-[#DCFCE7] text-[#166534]"
                  : "bg-[#FEE2E2] text-[#DC2626]"
              }`}
              role="status"
            >
              {message}
            </p>
          )}
          {showForm && (
            <form
              className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
              onSubmit={submit}
            >
              <h2 className="text-[15px] font-semibold text-[#172033]">
                {editingArticle ? "Edit Artikel" : "Buat Artikel Baru"}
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
              <label className="mt-3 block text-[12px] font-semibold text-[#172033]">
                Sumber HTTPS (opsional)
                <input
                  className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px]"
                  onChange={(event) => setSourceUrl(event.target.value)}
                  pattern="https://.+"
                  placeholder="https://..."
                  type="url"
                  value={sourceUrl}
                />
              </label>
              <div className="mt-4 flex gap-2">
                <button
                  className="h-[44px] flex-1 rounded-[16px] border border-[#E5E7EB] text-[13px] font-semibold text-[#627188]"
                  onClick={() => {
                    setShowForm(false);
                    setEditingArticle(null);
                  }}
                  type="button"
                >
                  Batal
                </button>
                <button
                  className="h-[44px] flex-1 rounded-[16px] bg-[#F5B800] text-[13px] font-semibold text-[#172033] disabled:opacity-60"
                  disabled={submitting}
                  type="submit"
                >
                  {submitting
                    ? "Menyimpan..."
                    : editingArticle
                      ? "Simpan Perubahan"
                      : "Terbitkan Artikel"}
                </button>
              </div>
            </form>
          )}
          <section>
            <h2 className="text-[15px] font-semibold leading-5 text-[#172033]">
              Daftar Konten Edukasi
            </h2>
            <div className="mt-2 space-y-2">
              {data?.articles?.length ? (
                data.articles.map((article) => (
                  <article
                    className="flex min-h-[94px] gap-3 rounded-[20px] border border-[#E5E7EB] bg-white p-[15px] shadow-[0px_1px_1px_#0000000d]"
                    key={article.id}
                  >
                    <div className="flex size-16 shrink-0 items-center justify-center rounded-[16px] bg-[#DBEAFE] text-[#2563EB]">
                      <Icon name="book" size={28} />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[11px] font-semibold tracking-[0.2px] text-[#627188]">
                          {article.category}
                        </p>
                        <span className="shrink-0 rounded-full bg-[#DCFCE7] px-2 py-[2px] text-[11px] font-semibold tracking-[0.2px] text-[#166534]">
                          {article.publishedAt ? "Terbit" : "Draf"}
                        </span>
                      </div>
                      <h3 className="line-clamp-2 text-[15px] font-semibold leading-5 text-[#172033]">
                        {article.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          className="text-[11px] font-semibold text-[#172033] underline decoration-[#F5B800] underline-offset-2"
                          onClick={() => startEditingArticle(article)}
                          type="button"
                        >
                          Edit Artikel
                        </button>
                        {article.sourceUrl && (
                          <a
                            className="text-[11px] font-semibold text-[#627188] underline"
                            href={article.sourceUrl}
                            rel="noreferrer"
                            target="_blank"
                          >
                            Sumber
                          </a>
                        )}
                      </div>
                    </div>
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
        <AidCoverageScreen
          onBack={() => setFeature("bantuan")}
          onNavigate={onNavigate}
        />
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
