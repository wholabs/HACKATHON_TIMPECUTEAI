"use client";

import { useCallback, useEffect, useState } from "react";

type JsonRecord = Record<string, unknown>;

type DashboardResponse = {
  data?: JsonRecord;
  errors?: Record<string, string>;
  lastSyncedAt?: string | null;
  syncStatus?: string;
  stale?: boolean;
  message?: string;
};

const fieldLabels: Record<string, string> = {
  author: "Penulis",
  berpotensi_tsunami: "Potensi tsunami",
  code_ga: "Kode gunung",
  date: "Tanggal",
  deskripsi: "Keterangan",
  elevation: "Ketinggian",
  expired_at: "Berlaku sampai",
  intensitas: "Intensitas",
  kedalaman: "Kedalaman",
  latitude: "Lintang",
  level: "Level",
  local_datetime: "Waktu lokal",
  local_time: "Waktu lokal",
  lokasi: "Lokasi",
  longitude: "Bujur",
  magnitude: "Magnitudo",
  nama_gunung_api: "Gunung api",
  noticenumber: "Nomor pemberitahuan",
  rekomendasi: "Rekomendasi",
  status: "Status",
  tingkat_aktivitas: "Tingkat aktivitas",
  title: "Judul",
  volcano: "Gunung api",
  zone: "Wilayah",
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordData(value: unknown): JsonRecord | undefined {
  if (!isRecord(value)) return undefined;
  return isRecord(value.data) ? value.data : value;
}

function labelFor(key: string) {
  return (
    fieldLabels[key] ??
    key
      .replaceAll("_", " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Ya" : "Tidak";
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(formatValue).join(", ");
  }
  if (isRecord(value)) {
    return Object.entries(value)
      .map(([key, item]) => `${labelFor(key)}: ${formatValue(item)}`)
      .join(" · ");
  }
  return "—";
}

function DataFields({ value }: { value: unknown }) {
  const record = isRecord(value) ? value : undefined;
  if (!record) {
    return (
      <p className="text-sm leading-6 text-slate-600">{formatValue(value)}</p>
    );
  }

  const entries = Object.entries(record);
  const visible = entries.slice(0, 6);
  const remaining = entries.slice(6);

  return (
    <>
      <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        {visible.map(([key, item]) => (
          <div className="min-w-0" key={key}>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {labelFor(key)}
            </dt>
            <dd className="mt-1 break-words text-sm leading-6 text-slate-800">
              {formatValue(item)}
            </dd>
          </div>
        ))}
      </dl>
      {remaining.length > 0 && (
        <details className="mt-4 border-t border-slate-100 pt-3">
          <summary className="cursor-pointer text-sm font-medium text-teal-800">
            Lihat semua {entries.length} field
          </summary>
          <dl className="mt-4 grid gap-x-5 gap-y-4 sm:grid-cols-2">
            {remaining.map(([key, item]) => (
              <div className="min-w-0" key={key}>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {labelFor(key)}
                </dt>
                <dd className="mt-1 break-words text-sm leading-6 text-slate-800">
                  {formatValue(item)}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </>
  );
}

function SectionCard({
  title,
  eyebrow,
  value,
  error,
  className = "",
}: {
  title: string;
  eyebrow: string;
  value: unknown;
  error?: string;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${className}`}
    >
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-800">
          {eyebrow}
        </p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight text-slate-950">
          {title}
        </h2>
      </div>
      {error ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-900">
          {error}
        </p>
      ) : value === undefined ? (
        <p className="text-sm text-slate-500">Belum ada data.</p>
      ) : (
        <DataFields value={value} />
      )}
    </section>
  );
}

function Metric({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );
}

function VolcanoStatus({ value }: { value: unknown }) {
  const response = isRecord(value) ? value : undefined;
  const latest = response && Array.isArray(response.latest) ? response.latest : [];

  if (latest.length === 0) {
    return <p className="text-sm text-slate-500">Belum ada ringkasan status.</p>;
  }

  return (
    <div className="space-y-3">
      {latest.map((entry, index) => {
        const status = isRecord(entry) ? entry : {};
        const volcanoes = Array.isArray(status.daftar_gunungapi)
          ? status.daftar_gunungapi
          : [];
        return (
          <div
            className="rounded-xl bg-slate-50 p-4"
            key={`${String(status.level)}-${index}`}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold text-slate-900">
                  {formatValue(status.status)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Level {formatValue(status.level)}
                </p>
              </div>
              <span className="rounded-full bg-teal-100 px-3 py-1 text-sm font-semibold text-teal-900">
                {formatValue(status.jumlah)}
              </span>
            </div>
            {volcanoes.length > 0 && (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                {volcanoes.map(formatValue).join(", ")}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PressReleases({ value }: { value: unknown }) {
  const response = isRecord(value) ? value : undefined;
  const reports = response && Array.isArray(response.data) ? response.data : [];

  if (reports.length === 0) {
    return <p className="text-sm text-slate-500">Belum ada laporan terbaru.</p>;
  }

  return (
    <ul className="divide-y divide-slate-100">
      {reports.map((item, index) => {
        const report = isRecord(item) ? item : {};
        const title = formatValue(report.title);
        const href =
          typeof report.detail_url === "string" ? report.detail_url : undefined;
        return (
          <li className="py-4 first:pt-0 last:pb-0" key={String(report.id ?? index)}>
            <p className="font-medium leading-6 text-slate-900">
              {href ? (
                <a
                  className="hover:text-teal-800"
                  href={href}
                  rel="noreferrer"
                  target="_blank"
                >
                  {title}
                </a>
              ) : (
                title
              )}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {[formatValue(report.date), formatValue(report.author)]
                .filter((part) => part !== "—")
                .join(" · ")}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

export default function Dashboard() {
  const [response, setResponse] = useState<DashboardResponse>();
  const [loading, setLoading] = useState(true);
  const [requestError, setRequestError] = useState<string>();

  const loadDashboard = useCallback(async () => {
    try {
      const result = await fetch("/api/dashboard", { cache: "no-store" });
      const body: unknown = await result.json();
      if (!isRecord(body)) {
        throw new Error("Respons server tidak valid.");
      }

      const payload = body as DashboardResponse;
      if (
        !result.ok &&
        (!payload.data || Object.keys(payload.data).length === 0)
      ) {
        throw new Error(payload.message ?? "Data MAGMA gagal dimuat.");
      }
      setResponse(payload);
      setRequestError(undefined);
    } catch (error) {
      setRequestError(
        error instanceof Error ? error.message : "Terjadi kesalahan jaringan.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setRequestError(undefined);
    await loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  const data = response?.data ?? {};
  const errors = response?.errors ?? {};
  const stats = isRecord(data.statistics) ? data.statistics : {};
  const volcanoCount = Array.isArray(data.volcanoList)
    ? String(data.volcanoList.length)
    : "—";
  const refreshedAt = response?.lastSyncedAt
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(response.lastSyncedAt))
    : "Belum pernah disinkronkan";

  return (
    <main className="min-h-screen bg-[#f5f7f6] text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-900 text-sm font-bold text-white">
              M
            </div>
            <div>
              <p className="text-sm font-bold tracking-wide text-slate-950">
                KENTONG
              </p>
              <p className="text-xs text-slate-500">Dashboard data geohazard</p>
            </div>
          </div>
          <button
            className="rounded-lg bg-teal-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-wait disabled:opacity-60"
            disabled={loading}
            onClick={() => void refresh()}
            type="button"
          >
            {loading ? "Memuat..." : "Muat ulang"}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-teal-800">
              Sumber: MAGMA Indonesia / PVMBG
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Ringkasan geohazard
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              Informasi gunung api, gempa bumi, gerakan tanah, dan laporan
              terbaru dari MAGMA Indonesia.
            </p>
          </div>
          <div className="text-xs text-slate-500 sm:text-right">
            <p>Sinkronisasi terakhir: {refreshedAt}</p>
            {response?.stale && (
              <p className="mt-1 font-medium text-amber-800">
                Data belum diperbarui dalam satu jam
              </p>
            )}
          </div>
        </div>

        {(requestError || response?.message) && (
          <div
            className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950"
            role="alert"
          >
            {requestError ?? response?.message}
            {requestError?.includes("DATABASE_URL") && (
              <p className="mt-1">
                Salin `.env.example` ke `.env.local`, konfigurasi database, lalu
                jalankan migrasi Prisma.
              </p>
            )}
          </div>
        )}

        <section
          aria-label="Statistik utama"
          className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <Metric
            label="Gunung api terpantau"
            note="Daftar gunung api MAGMA"
            value={loading && !response ? "…" : volcanoCount}
          />
          <Metric
            label="Laporan aktivitas (VAR)"
            note="Statistik laporan"
            value={formatValue(stats.var)}
          />
          <Metric
            label="Kejadian letusan (VEN)"
            note="Statistik laporan"
            value={formatValue(stats.ven)}
          />
          <Metric
            label="Pemberitahuan penerbangan (VONA)"
            note="Statistik laporan"
            value={formatValue(stats.vona)}
          />
        </section>

        <section className="mt-8 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-800">
                Gunung api
              </p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight">
                Tingkat aktivitas terkini
              </h2>
            </div>
            {errors.volcanoStatus ? (
              <p className="text-sm text-amber-800">{errors.volcanoStatus}</p>
            ) : (
              <VolcanoStatus value={data.volcanoStatus} />
            )}
          </div>
          <SectionCard
            eyebrow="Gempa bumi & tsunami"
            error={errors.latestEarthquake}
            title="Kejadian gempa terbaru"
            value={recordData(data.latestEarthquake)}
          />
          <SectionCard
            eyebrow="Gerakan tanah"
            error={errors.latestLandslide}
            title="Tanggapan kejadian terbaru"
            value={recordData(data.latestLandslide)}
          />
          <SectionCard
            eyebrow="Aktivitas vulkanik"
            error={errors.latestEruption}
            title="Letusan terbaru"
            value={recordData(data.latestEruption)}
          />
          <SectionCard
            eyebrow="Keselamatan penerbangan"
            error={errors.latestVona}
            title="Pemberitahuan VONA terbaru"
            value={recordData(data.latestVona)}
          />
          <SectionCard
            eyebrow="Ringkasan MAGMA"
            error={errors.highlights}
            title="Sorotan geohazard"
            value={data.highlights}
          />
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="mb-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-800">
                Informasi resmi
              </p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight">
                Laporan khusus terbaru
              </h2>
            </div>
            {errors.pressReleases ? (
              <p className="text-sm text-amber-800">{errors.pressReleases}</p>
            ) : (
              <PressReleases value={data.pressReleases} />
            )}
          </div>
        </section>

        <footer className="mt-8 border-t border-slate-200 pt-5 text-xs leading-5 text-slate-500">
          Data bersumber dari MAGMA Indonesia / PVMBG melalui API resmi. Dashboard
          menampilkan ringkasan dan waktu sinkronisasi; ketersediaan mengikuti
          layanan sumber. KENTONG bukan kanal peringatan resmi PVMBG/BPBD.
          Ikuti informasi dan arahan resmi untuk keputusan darurat.
        </footer>
      </div>
    </main>
  );
}
