"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AgencyBottomNav, type AgencyNavKey } from "./agency-bottom-nav";
import { Icon } from "./icons";
import { MobileShell } from "./mobile-shell";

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

type FeatureData = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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
    setLoading(true);
    setError(undefined);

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
  onBack,
  onRefresh,
  active,
  onNavigate,
  children,
}: {
  title: string;
  onBack: () => void;
  onRefresh?: () => void;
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
          <Icon name="arrow-left" size={22} />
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
            <Icon name="refresh" size={20} />
          </button>
        ) : (
          <span className="size-10" />
        )}
      </header>
      <div className="kentong-scrollbar flex-1 overflow-y-auto px-4 pb-[82px] pt-4 sm:px-8 lg:px-12 lg:pb-12">
        <div className="mx-auto w-full max-w-[1184px]">{children}</div>
      </div>
      <AgencyBottomNav active={active} onNavigate={onNavigate} />
    </MobileShell>
  );
}

function CommandCenterScreen({
  name,
  onOpenFeature,
}: {
  name: string;
  onOpenFeature: (feature: AgencyFeatureKey) => void;
}) {
  const summary = useApiData<AgencySummary>("/api/v1/agency/summary");
  const coverage = useApiData<{
    coverage: Array<{ district: string | null; remaining: number }>;
  }>("/api/v1/agency/aid-coverage");
  const alerts = useApiData<{ alerts: AlertItem[] }>("/api/v1/alerts");
  const reports = useApiData<{ reports: CitizenReport[] }>("/api/v1/reports");
  const loading =
    summary.loading || coverage.loading || alerts.loading || reports.loading;
  const error =
    summary.error ?? coverage.error ?? alerts.error ?? reports.error;
  const aidRemaining =
    coverage.data?.coverage?.reduce(
      (total, item) => total + item.remaining,
      0,
    ) ?? 0;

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
          <span className="rounded-full bg-[#16A34A] px-3 py-1 text-[11px] font-semibold">
            Live
          </span>
        </div>
        {loading && <LoadingState />}
        {error && <ErrorState message={error} />}
        {!loading && !error && (
          <div className="mt-5 grid grid-cols-3 gap-2">
            {[
              ["Terdampak", summary.data?.registeredCitizens ?? 0],
              ["Posko", summary.data?.evacuationSites ?? 0],
              ["Aman", Math.max(0, (summary.data?.registeredCitizens ?? 0) - (summary.data?.occupiedPeople ?? 0))],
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
          <span className="text-[12px] text-[#627188]">Belum Konfirmasi</span>
          <span className="mt-1 block text-[22px] font-bold text-[#DC2626]">
            {summary.data?.registeredCitizens ?? 0}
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
            Status Gunung Merapi
          </h2>
          <span className="rounded-full bg-[#FFF3C4] px-3 py-1 text-[11px] font-semibold text-[#92400E]">
            Level II • Waspada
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
    latestRunError?: string | null;
    stale?: boolean;
  }>("/api/dashboard");
  const volcanoes = useApiData<{ volcanoes: Array<{ code: string; name: string; activityStatus?: string | null }> }>(
    "/api/v1/volcanoes",
  );

  return (
    <AgencyPageShell
      title="Monitoring MAGMA"
      onBack={onBack}
      active="analitik"
      onNavigate={onNavigate}
      onRefresh={dashboard.reload}
    >
      {dashboard.loading || volcanoes.loading ? (
        <LoadingState />
      ) : (
        <>
          {dashboard.error && <ErrorState message={dashboard.error} />}
          <section
            className={`rounded-[20px] border p-4 ${
              dashboard.data?.syncStatus === "SUCCESS"
                ? "border-[#16A34A]/30 bg-[#DCFCE7]"
                : dashboard.data?.syncStatus === "FAILED"
                  ? "border-[#DC2626]/30 bg-[#FEE2E2]"
                  : "border-[#F5B800]/40 bg-[#FFF9E8]"
            }`}
          >
            <p
              className={`text-[12px] font-semibold ${
                dashboard.data?.syncStatus === "SUCCESS"
                  ? "text-[#166534]"
                  : dashboard.data?.syncStatus === "FAILED"
                    ? "text-[#DC2626]"
                    : "text-[#92400E]"
              }`}
            >
              {dashboard.data?.syncStatus === "SUCCESS"
                ? "API MAGMA Indonesia Tersinkron"
                : dashboard.data?.syncStatus === "FAILED"
                  ? "Sinkronisasi MAGMA Belum Berhasil"
                  : "Sinkronisasi MAGMA Belum Dijalankan"}
            </p>
            <p className="mt-1 text-[12px] leading-5 text-[#627188]">
              Status: {dashboard.data?.syncStatus ?? "NOT_SYNCED"} •{" "}
              {dashboard.data?.stale ? "Data belum segar" : "Data segar"}
            </p>
            {dashboard.data?.latestRunError && (
              <p className="mt-2 text-[12px] leading-5 text-[#DC2626]">
                {dashboard.data.latestRunError}
              </p>
            )}
          </section>
          <section className="mt-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Daftar Gunung Api Terpantau
            </h2>
            <div className="mt-3 space-y-3">
              {volcanoes.data?.volcanoes?.length ? (
                volcanoes.data.volcanoes.map((volcano) => (
                  <article
                    className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
                    key={volcano.code}
                  >
                    <h3 className="text-[15px] font-semibold text-[#172033]">
                      {volcano.name}
                    </h3>
                    <p className="mt-1 text-[12px] text-[#627188]">
                      {volcano.activityStatus ?? "Status belum tersedia"}
                    </p>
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
  const [title, setTitle] = useState("Peringatan Hujan Abu");
  const [body, setBody] = useState("Hujan abu vulkanik terdeteksi.");
  const [level, setLevel] = useState<AlertItem["level"]>("WATCH");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setMessage(undefined);
    try {
      await fetchJson("/api/v1/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volcanoCode: "MERAPI",
          sourceEndpoint: "/api/v2/volcano/list/status",
          sourceHash: "0".repeat(64),
          officialSourceUrl: "https://www.esdm.go.id/",
          officialRecommendation:
            "Ikuti arahan BPBD dan PVMBG serta hindari radius bahaya.",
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
          volcanoCode: "MERAPI",
          geometryGeoJson,
          sourceAuthority: "BPBD DIY",
          sourceTitle: "Peta Zona Bahaya Merapi",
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
  const [name, setName] = useState("Posko Merapi");
  const [address, setAddress] = useState("Jl. Kaliurang");
  const [capacity, setCapacity] = useState("500");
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
          latitude: -7.46,
          longitude: 110.43,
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
  const [item, setItem] = useState("Masker N95");
  const [quantity, setQuantity] = useState("100");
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
          unit: "paket",
          priority: "HIGH",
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
  const [title, setTitle] = useState("Panduan Isi Tas Siaga");
  const [category, setCategory] = useState("Kesiapsiagaan");
  const [content, setContent] = useState(
    "Siapkan air minum, makanan tahan lama, masker N95, senter, P3K, dan dokumen penting.",
  );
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

export function AgencyApp({ name }: { name: string }) {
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
        <CommandCenterScreen name={name} onOpenFeature={setFeature} />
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
