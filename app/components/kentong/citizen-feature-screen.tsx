"use client";

import Image from "next/image";
import {
  useCallback,
  createContext,
  useEffect,
  useState,
  useContext,
  type FormEvent,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "./icons";
import { MobileShell } from "./mobile-shell";
import {
  MobileBottomNav,
  type MobileNavKey,
} from "./mobile-bottom-nav";
import { KentongMark } from "./brand";

export type CitizenFeatureKey =
  | "peringatan"
  | "peta"
  | "evakuasi"
  | "keselamatan"
  | "laporan"
  | "ai"
  | "bantuan"
  | "edukasi"
  | "notifikasi"
  | "profil";

type AlertItem = {
  id: string;
  volcanoCode?: string;
  title?: string;
  body?: string;
  level?: "INFO" | "WATCH" | "WARNING" | "EVACUATE";
  officialSourceUrl?: string;
  officialRecommendation?: string;
  activatedAt?: string | null;
};

type EvacuationPoint = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  capacity: number;
  status: "OPEN" | "FULL" | "CLOSED";
  occupancy: number;
  availableCapacity: number;
};

type HazardZone = {
  id: string;
  name: string;
  volcanoCode: string;
  status: "DRAFT" | "ACTIVE" | "RETIRED";
  geometryGeoJson?: unknown;
};

type AidNeed = {
  id: string;
  item: string;
  description?: string | null;
  quantity: number;
  allocated: number;
  fulfilled: number;
  unit: string;
  status: string;
  priority?: string;
  district?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

type CitizenSummary = {
  alerts?: AlertItem[];
  latestConfirmation?: {
    status: "SAFE" | "NEEDS_ASSISTANCE";
    createdAt: string;
  } | null;
  evacuationPoints?: EvacuationPoint[];
  evacuationStays?: Array<{
    id: string;
    persons: number;
    checkedInAt: string;
    point: {
      id: string;
      name: string;
      address: string;
      status: string;
    };
  }>;
};

type ReportItem = {
  id: string;
  title: string;
  description: string;
  status: string;
  type: string;
  createdAt: string;
};

type NotificationItem = {
  id: string;
  title: string;
  body: string;
  status: "PENDING" | "SENT" | "FAILED" | "READ";
  createdAt: string;
};

type EducationArticle = {
  id: string;
  title: string;
  category: string;
  content: string;
  publishedAt?: string | null;
};

type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: "CITIZEN" | "AGENCY";
  districtCode?: string | null;
};

type FeatureData = Record<string, unknown>;

type FeatureNavContextValue = {
  activeFeature: CitizenFeatureKey;
  onHome: () => void;
  onOpenFeature: (feature: CitizenFeatureKey) => void;
};

const FeatureNavContext = createContext<FeatureNavContextValue | undefined>(
  undefined,
);

type ApiResponse = {
  message?: string;
};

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

function getCurrentCoordinates(): Promise<{
  latitude: number;
  longitude: number;
}> {
  if (!navigator.geolocation) {
    return Promise.reject(new Error("Perangkat ini tidak menyediakan lokasi GPS."));
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (error) => {
        const message =
          error.code === error.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Aktifkan izin lokasi atau batalkan pilihan berbagi koordinat."
            : error.code === error.TIMEOUT
              ? "Waktu permintaan lokasi habis. Coba lagi."
              : "Lokasi perangkat tidak dapat diperoleh.";
        reject(new Error(message));
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  });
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

function alertLevelLabel(level?: AlertItem["level"]) {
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

function alertLevelIndex(level?: AlertItem["level"]) {
  switch (level) {
    case "EVACUATE":
      return 3;
    case "WARNING":
      return 2;
    case "WATCH":
      return 1;
    default:
      return 0;
  }
}

type GeoJsonPoint = [number, number];
type GeoJsonRing = GeoJsonPoint[];
type GeoJsonGeometry =
  | { type: "Polygon"; coordinates: GeoJsonRing[] }
  | { type: "MultiPolygon"; coordinates: GeoJsonRing[][] };

function isCoordinate(value: unknown): value is GeoJsonPoint {
    return (
      Array.isArray(value) &&
      value.length >= 2 &&
      typeof value[0] === "number" &&
      typeof value[1] === "number"
    );
}

function isRing(value: unknown): value is GeoJsonRing {
    return Array.isArray(value) && value.every(isCoordinate);
}

function isPolygon(value: unknown): value is GeoJsonRing[] {
    return Array.isArray(value) && value.every(isRing);
}

function isMultiPolygon(value: unknown): value is GeoJsonRing[][] {
    return Array.isArray(value) && value.every(isPolygon);
}

function parseGeoJson(value: unknown): GeoJsonGeometry | undefined {
    if (!isRecord(value)) return undefined;
    if (value.type === "Polygon" && isPolygon(value.coordinates)) {
      return { type: "Polygon", coordinates: value.coordinates };
    }
    if (value.type === "MultiPolygon" && isMultiPolygon(value.coordinates)) {
      return { type: "MultiPolygon", coordinates: value.coordinates };
    }
    return undefined;
}

function geometryRings(geometry?: GeoJsonGeometry) {
    if (!geometry) return [];
    if (geometry.type === "Polygon") {
      return geometry.coordinates;
    }
    return geometry.coordinates.flat();
}

function geometryBounds(
  zones: HazardZone[],
  points: EvacuationPoint[],
  needs: AidNeed[] = [],
) {
    const coordinates = zones.flatMap((zone) =>
      geometryRings(parseGeoJson(zone.geometryGeoJson)).flat(),
    );
    points.forEach((point) => coordinates.push([point.longitude, point.latitude]));
    needs.forEach((need) => {
      if (need.longitude !== null && need.longitude !== undefined &&
        need.latitude !== null && need.latitude !== undefined) {
        coordinates.push([need.longitude, need.latitude]);
      }
    });

    if (coordinates.length === 0) {
      return { minLon: 110, maxLon: 111, minLat: -8, maxLat: -7 };
    }

    const longitude = coordinates.map(([lon]) => lon);
    const latitude = coordinates.map(([, lat]) => lat);
    return {
      minLon: Math.min(...longitude),
      maxLon: Math.max(...longitude),
      minLat: Math.min(...latitude),
      maxLat: Math.max(...latitude),
    };
}

function projectPoint(
    point: GeoJsonPoint,
    bounds: ReturnType<typeof geometryBounds>,
  ) {
    const lonRange = Math.max(bounds.maxLon - bounds.minLon, 0.001);
    const latRange = Math.max(bounds.maxLat - bounds.minLat, 0.001);
    return [
      ((point[0] - bounds.minLon) / lonRange) * 390,
      ((bounds.maxLat - point[1]) / latRange) * 700,
    ] as const;
}

function zoneSvgPaths(zones: HazardZone[], bounds: ReturnType<typeof geometryBounds>) {
    return zones.flatMap((zone) =>
      geometryRings(parseGeoJson(zone.geometryGeoJson)).map((ring) =>
        ring
          .map((point, index) => {
            const [x, y] = projectPoint(point, bounds);
            return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" ") + " Z",
      ),
    );
}

function reportStatusLabel(status: string) {
  switch (status) {
    case "SUBMITTED":
      return "Terkirim";
    case "VERIFIED":
      return "Terverifikasi";
    case "IN_PROGRESS":
      return "Diproses";
    case "RESOLVED":
      return "Selesai";
    case "REJECTED":
      return "Ditolak";
    default:
      return status;
  }
}

function FeaturePageShell({
  title,
  onBack,
  onRefresh,
  children,
}: {
  title: string;
  onBack: () => void;
  onRefresh?: () => void;
  children: ReactNode;
}) {
  const featureNav = useContext(FeatureNavContext);
  const activeNav: MobileNavKey =
    featureNav?.activeFeature === "peta"
      ? "peta"
      : featureNav?.activeFeature === "evakuasi"
        ? "evakuasi"
        : featureNav?.activeFeature === "bantuan"
          ? "bantuan"
          : featureNav?.activeFeature === "profil"
            ? "profil"
            : "home";

  return (
    <MobileShell className="kentong-mobile-app bg-[#F5F7FA] md:grid md:grid-cols-[198px_minmax(0,1fr)]">
      <aside className="hidden border-r border-[#E8EDF3] bg-white px-4 py-6 md:flex md:flex-col">
          <div className="mb-7 flex flex-col items-center text-center">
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
          <nav aria-label="Navigasi desktop warga" className="flex flex-col gap-1">
            {[
              ["home", "Beranda", "home"],
              ["peta", "Peta", "map"],
              ["evakuasi", "Evakuasi", "walk"],
              ["bantuan", "Bantuan", "shield"],
              ["notifikasi", "Notifikasi", "bell"],
              ["profil", "Profil", "person"],
            ].map(([key, label, icon]) => {
              const selected =
                key === "home"
                  ? activeNav === "home"
                  : key === activeNav;
              return (
                <button
                  className={`flex h-11 items-center gap-3 rounded-[12px] px-3 text-left text-[13px] transition ${
                    selected
                      ? "bg-[#FFF7DF] font-semibold text-[#17243B]"
                      : "font-medium text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#17243B]"
                  }`}
                  key={key}
                  onClick={() => {
                    if (key === "home") featureNav?.onHome();
                    if (key === "peta") featureNav?.onOpenFeature("peta");
                    if (key === "evakuasi") featureNav?.onOpenFeature("evakuasi");
                    if (key === "bantuan") featureNav?.onOpenFeature("bantuan");
                    if (key === "notifikasi")
                      featureNav?.onOpenFeature("notifikasi");
                    if (key === "profil") featureNav?.onOpenFeature("profil");
                  }}
                  type="button"
                >
                  <Icon name={icon as IconName} size={20} />
                  {label}
                </button>
              );
            })}
          </nav>
          <button
            aria-label="Buka panduan kesiapsiagaan"
            className="group mt-auto overflow-hidden rounded-[16px] border border-[#E8EDF3] bg-[#F8FAFC] text-left transition hover:border-[#E9D38A]"
            onClick={() => featureNav?.onOpenFeature("edukasi")}
            type="button"
          >
            <span className="block p-3">
              <span className="block text-[9px] font-bold uppercase tracking-[0.11em] text-[#A36A00]">
                KESIAPSIAGAAN
              </span>
              <span className="mt-1.5 block text-[11px] font-bold text-[#17243B]">
                Panduan keselamatan
              </span>
              <span className="mt-0.5 block text-[9px] leading-4 text-[#64748B]">
                Ikuti informasi resmi dan tetap siaga.
              </span>
            </span>
            <span className="relative block h-[72px]">
              <Image
                alt="Ilustrasi pemandangan Gunung Merapi"
                className="object-cover object-[center_57%]"
                fill
                sizes="166px"
                src="/kentong/merapi.png"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-[#14243B]/65 via-[#14243B]/10 to-transparent" />
              <span className="absolute bottom-1.5 right-2 rounded-full bg-[#14243B]/55 px-1.5 py-0.5 text-[7px] font-medium text-white/90">
                Foto ilustrasi
              </span>
            </span>
          </button>
      </aside>
      <div className="min-w-0 md:flex md:min-h-0 md:flex-col">
      <header className="flex h-[69px] shrink-0 items-center justify-between border-b border-[#E8EDF3] bg-white px-4 lg:h-[82px] lg:bg-white/75 lg:px-6 lg:backdrop-blur-xl">
        <button
          aria-label="Kembali"
          className="flex size-10 items-center justify-center rounded-full text-[#172033]"
          onClick={onBack}
          type="button"
        >
          <Icon name="arrow-left" size={22} />
        </button>
        <div className="min-w-0 text-center md:text-left">
          <p className="hidden text-[10px] font-bold uppercase tracking-[0.16em] text-[#627188] md:block">
            Portal Warga
          </p>
          <h1 className="truncate text-[17px] font-bold tracking-[-0.1px] text-[#172033]">
            {title}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden h-8 items-center rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-[11px] font-semibold text-[#627188] md:flex">
            Warga
          </span>
          {onRefresh ? (
            <button
              aria-label="Perbarui data"
              className="flex size-10 items-center justify-center rounded-full text-[#172033]"
              onClick={onRefresh}
              type="button"
            >
              <Icon name="refresh" size={20} />
            </button>
          ) : (
            <span className="size-10" />
          )}
        </div>
      </header>
      <div className="kentong-scrollbar relative z-[1] flex-1 overflow-y-auto px-4 pb-[82px] pt-4 sm:px-8 sm:pb-8 lg:px-6 lg:pb-8">
        <div className="mx-auto w-full max-w-[1184px]">{children}</div>
      </div>
      {featureNav && (
        <MobileBottomNav
          active={activeNav}
          onNavigate={(key) => {
            if (key === "home") featureNav.onHome();
            if (key === "peta") featureNav.onOpenFeature("peta");
            if (key === "evakuasi") featureNav.onOpenFeature("evakuasi");
            if (key === "bantuan") featureNav.onOpenFeature("bantuan");
            if (key === "profil") featureNav.onOpenFeature("profil");
          }}
        />
      )}
      </div>
    </MobileShell>
  );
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

function PeringatanScreen({
  onBack,
  onOpenFeature,
}: {
  onBack: () => void;
  onOpenFeature: (feature: CitizenFeatureKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{ alerts: AlertItem[] }>(
    "/api/v1/alerts",
  );
  const alert = data?.alerts?.[0];
  const levelIndex = alertLevelIndex(alert?.level);

  return (
    <FeaturePageShell title="Peringatan Dini" onBack={onBack} onRefresh={reload}>
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && !alert && (
        <EmptyState message="Belum ada peringatan aktif dari instansi." />
      )}

      {alert && (
        <div className="space-y-4">
          <section className="rounded-[20px] bg-[#F5B800] p-5 text-center shadow-sm">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#172033] text-[#F5B800]">
              <Icon name="warning" size={28} />
            </div>
            <p className="mt-3 text-[12px] font-semibold tracking-[0.6px] text-[#172033]/70">
              PERINGATAN DINI RESMI
            </p>
            <h2 className="mt-1 text-[28px] font-extrabold tracking-[-0.4px] text-[#172033]">
              {alertLevelLabel(alert.level)}
            </h2>
            <p className="mt-2 text-[14px] leading-5 text-[#172033]">
              {alert.body ?? alert.officialRecommendation ?? "Belum ada detail."}
            </p>
            <p className="mt-3 text-[12px] font-medium text-[#172033]">
              {formatRelativeTime(alert.activatedAt)}
            </p>
          </section>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[12px] font-semibold text-[#172033]">
              Tingkat Aktivitas Vulkanik
            </h2>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {["Normal", "Waspada", "Siaga", "Awas"].map((label, index) => (
                <span
                  className={`rounded-[8px] py-2 text-center text-[11px] font-semibold ${
                    index === levelIndex
                      ? "bg-[#F5B800] text-[#172033] ring-2 ring-[#172033]"
                      : "bg-[#F1F5F9] text-[#627188]"
                  }`}
                  key={label}
                >
                  {label}
                </span>
              ))}
            </div>
          </section>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Sumber Informasi Resmi
            </h2>
            <p className="mt-2 text-[13px] leading-5 text-[#627188]">
              {alert.volcanoCode
                ? `Gunung api: ${alert.volcanoCode}`
                : "Kode gunung belum tersedia"}
            </p>
            {alert.officialSourceUrl && (
              <a
                className="mt-2 inline-block text-[13px] font-semibold text-[#2563EB]"
                href={alert.officialSourceUrl}
                rel="noreferrer"
                target="_blank"
              >
                Buka sumber resmi
              </a>
            )}
          </section>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Instruksi Keselamatan
            </h2>
            <p className="mt-2 text-[13px] leading-6 text-[#1F2937]">
              {alert.officialRecommendation ??
                "Ikuti arahan resmi BPBD dan PVMBG."}
            </p>
          </section>

          <button
            className="h-[48px] w-full rounded-[16px] border border-[#E5E7EB] bg-white text-[14px] font-semibold text-[#172033]"
            onClick={() => onOpenFeature("peta")}
            type="button"
          >
            Buka Peta Zona Bahaya
          </button>
        </div>
      )}
    </FeaturePageShell>
  );
}

function PetaScreen({
  onBack,
  onOpenFeature,
}: {
  onBack: () => void;
  onOpenFeature: (feature: CitizenFeatureKey) => void;
}) {
  const zones = useApiData<{ zones: HazardZone[] }>("/api/v1/hazard-zones");
  const points = useApiData<{ points: EvacuationPoint[] }>(
    "/api/v1/evacuation-points",
  );
  const alerts = useApiData<{ alerts: AlertItem[] }>("/api/v1/alerts");
  const needs = useApiData<{ needs: AidNeed[] }>("/api/v1/aid-needs");
  const [activeLayer, setActiveLayer] = useState("Semua Lapisan");
  const [search, setSearch] = useState("");
  const [selectedPoint, setSelectedPoint] = useState<EvacuationPoint>();
  const [selectedNeed, setSelectedNeed] = useState<AidNeed>();
  const availableNeeds = needs.data?.needs ?? [];
  const mappedNeeds = availableNeeds.filter(
    (need): need is AidNeed & { latitude: number; longitude: number } =>
      need.latitude !== null &&
      need.latitude !== undefined &&
      need.longitude !== null &&
      need.longitude !== undefined,
  );
  const bounds = geometryBounds(
    activeLayer === "Pengungsian" || activeLayer === "Logistik"
      ? []
      : zones.data?.zones ?? [],
    activeLayer === "Zona Bahaya" || activeLayer === "Logistik"
      ? []
      : points.data?.points ?? [],
    activeLayer === "Semua Lapisan" || activeLayer === "Logistik"
      ? mappedNeeds
      : [],
  );
  const zonePaths = zoneSvgPaths(zones.data?.zones ?? [], bounds);

  const filteredPoints =
    points.data?.points?.filter((point) =>
      `${point.name} ${point.address}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) ?? [];
  const filteredNeeds = mappedNeeds.filter((need) =>
    `${need.item} ${need.description ?? ""} ${need.district ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const visibleZoneLayer =
    activeLayer === "Semua Lapisan" || activeLayer === "Zona Bahaya";
  const visiblePointLayer =
    activeLayer === "Semua Lapisan" || activeLayer === "Pengungsian";
  const visibleNeedsLayer =
    activeLayer === "Semua Lapisan" || activeLayer === "Logistik";
  const hasVisibleMapData =
    (visibleZoneLayer && zonePaths.length > 0) ||
    (visiblePointLayer && filteredPoints.length > 0) ||
    (visibleNeedsLayer && filteredNeeds.length > 0);
  const displayedNeed =
    selectedNeed ??
    (activeLayer === "Logistik" ? filteredNeeds[0] : undefined);
  const displayedPoint =
    selectedPoint ?? (visiblePointLayer ? filteredPoints[0] : undefined);
  const activeAlert = alerts.data?.alerts?.[0];
  const loading =
    zones.loading || points.loading || alerts.loading || needs.loading;
  const error = zones.error ?? points.error ?? alerts.error ?? needs.error;

  return (
    <FeaturePageShell title="Peta Bencana" onBack={onBack}>
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}

      {!loading && !error && (
        <div className="relative min-h-[560px] overflow-hidden rounded-[20px] border border-[#E5E7EB] bg-[#F1F5F9] md:min-h-[700px]">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(0deg,transparent_24px,#DCE5EC_25px,transparent_26px),linear-gradient(90deg,transparent_24px,#DCE5EC_25px,transparent_26px)] bg-[size:26px_26px] opacity-55"
          />

          {activeLayer !== "Pengungsian" &&
            activeLayer !== "Logistik" &&
            zonePaths.length > 0 && (
              <svg
                aria-hidden="true"
                className="absolute inset-0 h-full w-full"
                preserveAspectRatio="none"
                viewBox="0 0 390 700"
              >
                {zonePaths.map((path, index) => (
                  <path
                    d={path}
                    fill="#DC2626"
                    fillOpacity="0.22"
                    key={`${path}-${index}`}
                    stroke="#DC2626"
                    strokeWidth="2"
                  />
                ))}
              </svg>
            )}

          {!hasVisibleMapData && (
            <div className="absolute inset-x-6 top-1/2 z-10 mx-auto max-w-[320px] -translate-y-1/2 rounded-[20px] border border-white bg-white/95 p-5 text-center shadow-[0_8px_24px_rgba(20,36,59,0.08)]">
              <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-[#EAF1FF] text-[#3979D9]">
                <Icon name="map" size={22} />
              </span>
              <h2 className="mt-3 text-[14px] font-bold text-[#14243B]">
                {activeLayer === "Logistik" && availableNeeds.length > 0
                  ? "Kebutuhan belum memiliki koordinat"
                  : "Data untuk lapisan ini belum tersedia"}
              </h2>
              <p className="mt-1 text-[11px] leading-5 text-[#64748B]">
                Data hanya ditampilkan jika tersedia dari API dan memiliki
                koordinat resmi. Peta ini tidak menggambar radius perkiraan.
              </p>
            </div>
          )}

          <div className="absolute inset-x-0 top-0 z-10 p-3">
            <input
              className="h-[44px] w-full rounded-[20px] border border-[#E5E7EB] bg-white px-4 text-[14px] outline-none"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari posko atau kebutuhan bantuan..."
              value={search}
            />
            <div className="mt-2 grid grid-cols-2 gap-2 md:flex md:overflow-x-auto">
              {["Semua Lapisan", "Zona Bahaya", "Pengungsian", "Logistik"].map(
                (layer) => (
                  <button
                    className={`min-h-10 w-full rounded-full px-3 py-2 text-[11px] font-semibold md:w-auto md:shrink-0 ${
                      activeLayer === layer
                        ? "bg-[#F5B800] text-[#172033]"
                        : "bg-white text-[#172033]"
                    }`}
                    key={layer}
                    onClick={() => {
                      setActiveLayer(layer);
                      setSelectedNeed(undefined);
                      setSelectedPoint(undefined);
                    }}
                    type="button"
                  >
                    {layer}
                  </button>
                ),
              )}
            </div>
          </div>

          {visiblePointLayer &&
            filteredPoints.map((point, index) => {
              const [x, y] = projectPoint(
                [point.longitude, point.latitude],
                bounds,
              );
              return (
                <button
                  aria-label={point.name}
                  className={`absolute flex size-10 items-center justify-center rounded-full border-2 border-white text-white shadow ${
                    point.status === "OPEN"
                      ? "bg-[#16A34A]"
                      : point.status === "FULL"
                        ? "bg-[#DC2626]"
                        : "bg-[#627188]"
                  }`}
                  key={point.id}
                  onClick={() => {
                    setSelectedPoint(point);
                    setSelectedNeed(undefined);
                  }}
                  style={{
                    left: `calc(${(x / 390) * 100}% - 20px)`,
                    top: `calc(${(y / 700) * 100}% - 20px)`,
                  }}
                  type="button"
                >
                  <Icon name="location" size={18} />
                  <span className="sr-only">{index + 1}</span>
                </button>
              );
            })}

          {visibleNeedsLayer &&
            filteredNeeds.map((need) => {
              const [x, y] = projectPoint(
                [need.longitude, need.latitude],
                bounds,
              );
              return (
                <button
                  aria-label={`Kebutuhan bantuan: ${need.item}`}
                  className="absolute flex size-10 items-center justify-center rounded-full border-2 border-white bg-[#EA580C] text-white shadow"
                  key={need.id}
                  onClick={() => {
                    setSelectedNeed(need);
                    setSelectedPoint(undefined);
                  }}
                  style={{
                    left: `calc(${(x / 390) * 100}% - 20px)`,
                    top: `calc(${(y / 700) * 100}% - 20px)`,
                  }}
                  type="button"
                >
                  <Icon name="warning" size={18} />
                </button>
              );
            })}

          <div className="absolute bottom-3 left-3 right-3 z-10 rounded-[20px] bg-white/95 p-4 shadow-xl">
            <p className="text-[11px] font-semibold text-[#627188]">
              {displayedNeed
                ? `Logistik • ${displayedNeed.priority ?? "Kebutuhan"}`
                : activeAlert
                  ? `${activeAlert.volcanoCode ?? "Gunung api"} • ${alertLevelLabel(activeAlert.level)}`
                  : "Belum ada peringatan aktif"}
            </p>
            <h2 className="mt-1 text-[15px] font-semibold text-[#172033]">
              {displayedNeed?.item ??
                displayedPoint?.name ??
                activeAlert?.title ??
                "Belum ada lokasi tersedia"}
            </h2>
            <p className="mt-1 text-[12px] leading-5 text-[#627188]">
              {displayedNeed
                ? `${displayedNeed.district ?? "Lokasi belum dicantumkan"} • ${displayedNeed.quantity - displayedNeed.fulfilled} ${displayedNeed.unit} dibutuhkan`
                : displayedPoint?.address ??
                  activeAlert?.body ??
                  "Data lokasi belum tersedia."}
            </p>
            <button
              className="mt-3 h-[36px] rounded-full bg-[#F5B800] px-4 text-[12px] font-semibold text-[#172033]"
              onClick={() =>
                onOpenFeature(displayedNeed ? "bantuan" : "peringatan")
              }
              type="button"
            >
              {displayedNeed ? "Lihat Kebutuhan" : "Lihat Detail"}
            </button>
          </div>
        </div>
      )}
    </FeaturePageShell>
  );
}

function EvakuasiScreen({
  onBack,
  onOpenFeature,
}: {
  onBack: () => void;
  onOpenFeature: (feature: CitizenFeatureKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{
    points: EvacuationPoint[];
  }>("/api/v1/evacuation-points");
  const summary = useApiData<CitizenSummary>("/api/v1/citizen/summary");
  const [selectedPoint, setSelectedPoint] = useState<EvacuationPoint>();
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string>();

  const point = selectedPoint ?? data?.points?.[0];
  const activeStay = summary.data?.evacuationStays?.[0];

  async function checkIn() {
    if (!point) return;
    setChecking(true);
    setMessage(undefined);
    try {
      await fetchJson(
        `/api/v1/evacuation-points/${point.id}/check-in`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ persons: 1 }),
        },
      );
      setMessage("Keberangkatan berhasil dikonfirmasi.");
      reload();
      summary.reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Konfirmasi keberangkatan gagal.",
      );
    } finally {
      setChecking(false);
    }
  }

  async function checkOut() {
      if (!activeStay) return;
      setChecking(true);
      setMessage(undefined);
      try {
        await fetchJson(
          `/api/v1/evacuation-points/${activeStay.point.id}/check-out`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
          },
        );
        setMessage("Check-out evakuasi berhasil.");
        reload();
        summary.reload();
      } catch (requestError) {
        setMessage(
          requestError instanceof Error
            ? requestError.message
            : "Check-out evakuasi gagal.",
        );
      } finally {
        setChecking(false);
    }
  }

  return (
    <FeaturePageShell
      title="Informasi Evakuasi"
      onBack={onBack}
      onRefresh={reload}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && !point && (
        <EmptyState message="Belum ada titik evakuasi tersedia." />
      )}

      {point && (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-[20px] border border-[#E5E7EB] bg-white">
            <div className="relative h-[176px]">
              <Image
                alt={point.name}
                className="object-cover"
                fill
                sizes="358px"
                src="/kentong/gedung-serbaguna-merapi.jpeg"
              />
              <span className="absolute bottom-3 right-3 rounded-full bg-[#DCFCE7] px-3 py-1 text-[12px] font-semibold text-[#166534]">
                {point.status === "OPEN" ? "Tersedia" : point.status}
              </span>
            </div>
            <div className="p-4">
              <h2 className="text-[20px] font-bold text-[#172033]">
                {point.name}
              </h2>
              <p className="mt-1 text-[12px] leading-5 text-[#627188]">
                {point.address}
              </p>
              <div className="mt-4 flex justify-between text-[12px]">
                <span className="text-[#627188]">
                  Kapasitas: {point.capacity} orang
                </span>
                <span className="font-semibold text-[#172033]">
                  {point.capacity
                    ? Math.round(
                        ((point.capacity - point.availableCapacity) /
                          point.capacity) *
                          100,
                      )
                    : 0}
                  %
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                  className="h-full rounded-full bg-[#16A34A]"
                  style={{
                    width: `${point.capacity ? Math.min(100, ((point.capacity - point.availableCapacity) / point.capacity) * 100) : 0}%`,
                  }}
                />
              </div>
              <p className="mt-3 rounded-[16px] bg-[#DBEAFE] px-3 py-2 text-[12px] font-semibold text-[#1E40AF]">
                Tersedia {point.availableCapacity} tempat pengungsi
              </p>
              <p className="mt-3 rounded-[16px] bg-[#FFF9E8] px-3 py-3 text-[12px] leading-5 text-[#172033]">
                Ikuti arahan petugas dan jalur evakuasi resmi.
              </p>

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
                disabled={
                  checking ||
                  (activeStay ? false : point.status !== "OPEN")
                }
                onClick={() =>
                  activeStay ? void checkOut() : void checkIn()
                }
                type="button"
              >
                {checking
                  ? "Memproses..."
                  : activeStay
                    ? "Konfirmasi Keberangkatan Selesai"
                    : "Konfirmasi Keberangkatan"}
              </button>
              <button
                className="mt-2 h-[48px] w-full rounded-[16px] border border-[#E5E7EB] bg-white text-[14px] font-semibold text-[#172033]"
                onClick={() => onOpenFeature("peta")}
                type="button"
              >
                Lihat Lokasi di Peta
              </button>
            </div>
          </section>

          {data?.points && data.points.length > 1 && (
            <section>
              <h2 className="text-[17px] font-bold text-[#172033]">
                Titik Kumpul Terdekat
              </h2>
              <div className="mt-3 space-y-2">
                {data.points.slice(1).map((item) => (
                  <button
                    className="flex w-full items-center justify-between rounded-[20px] border border-[#E5E7EB] bg-white p-3 text-left"
                    key={item.id}
                    onClick={() => setSelectedPoint(item)}
                    type="button"
                  >
                    <span>
                      <span className="block text-[15px] font-semibold text-[#172033]">
                        {item.name}
                      </span>
                      <span className="block text-[12px] text-[#627188]">
                        {item.address}
                      </span>
                    </span>
                    <Icon name="chevron-right" size={18} />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </FeaturePageShell>
  );
}

function KeselamatanScreen({
  onBack,
  name,
}: {
  onBack: () => void;
  name: string;
}) {
  const { data, loading, error, reload } = useApiData<CitizenSummary>(
    "/api/v1/citizen/summary",
  );
  const [status, setStatus] = useState<"SAFE" | "NEEDS_ASSISTANCE">("SAFE");
  const [pointId, setPointId] = useState("");
  const [shareCoordinates, setShareCoordinates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();

  const current = data?.latestConfirmation;
  const selectedPoint = data?.evacuationPoints?.find(
    (point) => point.id === pointId,
  );

  async function submit() {
    setSubmitting(true);
    setMessage(undefined);
    try {
      const coordinates =
        status === "NEEDS_ASSISTANCE" && shareCoordinates
          ? await getCurrentCoordinates()
          : undefined;
      await fetchJson<{ confirmation: { status: string } }>(
        "/api/v1/safety-confirmations",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status,
            note: selectedPoint
              ? `Lokasi evakuasi: ${selectedPoint.name}`
              : undefined,
            ...(coordinates ?? {}),
            locationConsent: Boolean(coordinates),
          }),
        },
      );
      setMessage("Status keselamatan berhasil dikirim.");
      reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Konfirmasi gagal disimpan.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FeaturePageShell
      title="Konfirmasi Keselamatan"
      onBack={onBack}
      onRefresh={reload}
    >
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-4">
          <section className="rounded-[20px] border border-[#16A34A]/30 bg-[#DCFCE7] p-4">
            <p className="text-[11px] font-semibold tracking-[0.275px] text-[#166534]">
              STATUS SAAT INI
            </p>
            <h2 className="mt-1 text-[20px] font-bold text-[#166534]">
              {current?.status === "NEEDS_ASSISTANCE"
                ? "Membutuhkan Bantuan"
                : current?.status === "SAFE"
                  ? "Sudah di Lokasi Aman"
                  : "Belum Terkonfirmasi"}
            </h2>
            <p className="mt-1 text-[12px] text-[#166534]/80">
              {formatRelativeTime(current?.createdAt)} • {name}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Pilih Status Kondisi Anda
            </h2>
            <button
              className="flex w-full items-center gap-3 rounded-[20px] border border-[#E5E7EB] bg-white p-4 text-left"
              disabled
              type="button"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-[#F1F5F9] text-[#627188]">
                <Icon name="person" size={20} />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-[#172033]">
                  Belum Terkonfirmasi
                </span>
                <span className="block text-[12px] text-[#627188]">
                  Belum didukung backend
                </span>
              </span>
            </button>
            <button
              className="flex w-full items-center gap-3 rounded-[20px] border border-[#E5E7EB] bg-white p-4 text-left"
              disabled
              type="button"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-[#FFF3C4] text-[#172033]">
                <Icon name="walk" size={20} />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-[#172033]">
                  Dalam Perjalanan
                </span>
                <span className="block text-[12px] text-[#627188]">
                  Belum didukung backend
                </span>
              </span>
            </button>
            <button
              className={`flex w-full items-center gap-3 rounded-[20px] border p-4 text-left ${
                status === "SAFE"
                  ? "border-[#F5B800] bg-[#FFF9E8]"
                  : "border-[#E5E7EB] bg-white"
              }`}
              onClick={() => setStatus("SAFE")}
              type="button"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-[#DCFCE7] text-[#16A34A]">
                <Icon name="check" size={20} />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-[#172033]">
                  Sudah di Lokasi Aman
                </span>
                <span className="block text-[12px] text-[#627188]">
                  Berada di rumah aman atau posko resmi
                </span>
              </span>
            </button>
            <button
              className={`flex w-full items-center gap-3 rounded-[20px] border p-4 text-left ${
                status === "NEEDS_ASSISTANCE"
                  ? "border-[#DC2626] bg-[#FEE2E2]"
                  : "border-[#DC2626]/40 bg-white"
              }`}
              onClick={() => setStatus("NEEDS_ASSISTANCE")}
              type="button"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-[#FEE2E2] text-[#DC2626]">
                <Icon name="warning" size={20} />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-[#DC2626]">
                  Membutuhkan Bantuan
                </span>
                <span className="block text-[12px] text-[#627188]">
                  Kirim sinyal darurat. Koordinat hanya dibagikan dengan izin Anda.
                </span>
              </span>
            </button>
          </section>

          {status === "NEEDS_ASSISTANCE" && (
            <label className="flex items-start gap-3 rounded-[20px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-[12px] leading-5 text-[#7F1D1D]">
              <input
                checked={shareCoordinates}
                className="mt-1 size-4 accent-[#DC2626]"
                onChange={(event) => setShareCoordinates(event.target.checked)}
                type="checkbox"
              />
              <span>
                Saya mengizinkan koordinat perangkat dikirim bersama sinyal
                bantuan. Lokasi diminta saat konfirmasi dikirim.
              </span>
            </label>
          )}

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <label className="block text-[12px] font-semibold text-[#172033]">
              Pilih Lokasi Evakuasi
              <select
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] bg-white px-3 text-[14px]"
                onChange={(event) => setPointId(event.target.value)}
                value={pointId}
              >
                <option value="">Tidak memilih lokasi</option>
                {data?.evacuationPoints?.map((point) => (
                  <option key={point.id} value={point.id}>
                    {point.name}
                  </option>
                ))}
              </select>
            </label>
          </section>

          {message && (
            <p
              className={`rounded-[12px] px-3 py-2 text-[12px] ${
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
            className="h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
            disabled={submitting}
            onClick={() => void submit()}
            type="button"
          >
            {submitting ? "Memproses..." : "Konfirmasi Status Keselamatan"}
          </button>
        </div>
      )}
    </FeaturePageShell>
  );
}

function ReportScreen({
  onBack,
}: {
  onBack: () => void;
}) {
  const { data, loading, error, reload } = useApiData<{ reports: ReportItem[] }>(
    "/api/v1/reports",
  );
  const volcanoes = useApiData<{
    volcanoes: Array<{ code: string; name: string }>;
  }>("/api/v1/volcanoes");
  const [category, setCategory] = useState("Lainnya");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [urgency, setUrgency] = useState("");
  const [volcanoCode, setVolcanoCode] = useState("");
  const [shareCoordinates, setShareCoordinates] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string>();

  const categoryMap: Record<
    string,
    { type: "EMERGENCY" | "CONDITION" | "AID_REQUEST"; title: string }
  > = {
    Erupsi: { type: "EMERGENCY", title: "Erupsi Gunung Api" },
    "Hujan abu": { type: "CONDITION", title: "Hujan Abu Vulkanik" },
    "Kerusakan fasilitas": {
      type: "CONDITION",
      title: "Kerusakan Fasilitas",
    },
    "Warga butuh pertolongan": {
      type: "EMERGENCY",
      title: "Warga Membutuhkan Pertolongan",
    },
    "Kebutuhan darurat": {
      type: "AID_REQUEST",
      title: "Kebutuhan Darurat",
    },
    Lainnya: { type: "CONDITION", title: "Laporan Kondisi Lapangan" },
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!urgency) {
      setMessage("Pilih tingkat urgensi laporan.");
      return;
    }
    setSubmitting(true);
    setMessage(undefined);

    try {
      const categoryData = categoryMap[category];
      const coordinates = shareCoordinates
        ? await getCurrentCoordinates()
        : undefined;
      await fetchJson<{ report: ReportItem }>("/api/v1/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: categoryData.type,
          title: categoryData.title,
          description: `${description}\nLokasi: ${location}\nUrgensi: ${urgency}`,
          ...(volcanoCode ? { volcanoCode } : {}),
          ...(coordinates ?? {}),
          mediaUrls: [],
          locationConsent: Boolean(coordinates),
        }),
      });
      setMessage("Laporan darurat berhasil dikirim.");
      reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Laporan gagal dikirim.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const latestReport = data?.reports?.[0];

  return (
    <FeaturePageShell title="Laporan Darurat" onBack={onBack} onRefresh={reload}>
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <form className="space-y-4" onSubmit={submit}>
          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <h2 className="text-[12px] font-semibold text-[#172033]">
              Kategori Kejadian
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {Object.keys(categoryMap).map((item) => (
                <button
                  className={`rounded-full px-3 py-2 text-[11px] font-semibold ${
                    category === item
                      ? "bg-[#F5B800] text-[#172033]"
                      : "bg-[#F1F5F9] text-[#172033]"
                  }`}
                  key={item}
                  onClick={() => setCategory(item)}
                  type="button"
                >
                  {item}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <label className="block text-[12px] font-semibold text-[#172033]">
              Deskripsi Kondisi Lapangan
              <textarea
                className="mt-2 min-h-[96px] w-full resize-none rounded-[12px] border border-[#E5E7EB] p-3 text-[14px] font-normal outline-none"
                onChange={(event) => setDescription(event.target.value)}
                required
                value={description}
              />
            </label>
          </section>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <p className="text-[12px] font-semibold text-[#172033]">
              Unggah Foto Bukti
            </p>
            <div className="mt-2 rounded-[16px] border-2 border-dashed border-[#E5E7EB] bg-[#F8FAFC] px-4 py-5 text-center text-[12px] text-[#627188]">
              Upload foto belum tersedia pada API saat ini.
            </div>
          </section>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <label className="block text-[12px] font-semibold text-[#172033]">
              Lokasi Kejadian
              <input
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] px-3 text-[14px] font-normal"
                onChange={(event) => setLocation(event.target.value)}
                required
                value={location}
              />
            </label>
            <label className="mt-3 flex items-start gap-3 text-[12px] leading-5 text-[#627188]">
              <input
                checked={shareCoordinates}
                className="mt-1 size-4 accent-[#F5B800]"
                onChange={(event) => setShareCoordinates(event.target.checked)}
                type="checkbox"
              />
              <span>
                Izinkan koordinat perangkat dikirim bersama laporan. Lokasi
                diminta saat laporan dikirim.
              </span>
            </label>
            <label className="mt-4 block text-[12px] font-semibold text-[#172033]">
              Gunung api terkait (opsional)
              <select
                className="mt-2 h-[44px] w-full rounded-[12px] border border-[#E5E7EB] bg-white px-3 text-[14px] font-normal"
                onChange={(event) => setVolcanoCode(event.target.value)}
                value={volcanoCode}
              >
                <option value="">Tidak dipilih</option>
                {volcanoes.data?.volcanoes?.map((volcano) => (
                  <option key={volcano.code} value={volcano.code}>
                    {volcano.name} ({volcano.code})
                  </option>
                ))}
              </select>
            </label>
            {volcanoes.error && (
              <p className="mt-2 text-[11px] text-[#DC2626]" role="alert">
                Data gunung tidak tersedia; laporan tetap dapat dikirim tanpa
                memilih gunung.
              </p>
            )}
          </section>

          <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
            <p className="text-[12px] font-semibold text-[#172033]">
              Tingkat Urgensi (dicatat dalam deskripsi laporan)
            </p>
            <div className="mt-3 flex gap-2">
              {["Rendah", "Sedang", "Tinggi", "Kritis"].map((item) => (
                <button
                  className={`rounded-[12px] border px-3 py-2 text-[11px] font-semibold ${
                    urgency === item
                      ? "border-[#F5B800] bg-[#FFF3C4] text-[#172033]"
                      : "border-[#E5E7EB] bg-white text-[#627188]"
                  }`}
                  key={item}
                  onClick={() => setUrgency(item)}
                  type="button"
                >
                  {item}
                </button>
              ))}
            </div>
          </section>

          {message && (
            <p
              className={`rounded-[12px] px-3 py-2 text-[12px] ${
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
            className="h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting ? "Mengirim..." : "Kirim Laporan Darurat"}
          </button>
        </form>
      )}

      {!loading && !error && latestReport && (
        <section className="mt-4 rounded-[20px] border border-[#E5E7EB] bg-white p-4">
          <p className="text-[12px] font-semibold text-[#627188]">
            Status Pelacakan Laporan
          </p>
          <h2 className="mt-2 text-[15px] font-semibold text-[#172033]">
            {latestReport.title}
          </h2>
          <p className="mt-1 text-[12px] text-[#627188]">
            {reportStatusLabel(latestReport.status)} •{" "}
            {formatRelativeTime(latestReport.createdAt)}
          </p>
        </section>
      )}
    </FeaturePageShell>
  );
}

function AiScreen({ onBack }: { onBack: () => void }) {
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(false);
  const [answer, setAnswer] = useState<string>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(undefined);
    setAnswer(undefined);

    try {
      const body = await fetchJson<{
        answer?: string;
        disclaimer?: string;
      }>("/api/v1/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          externalProcessingConsent: consent,
        }),
      });
      if (!body.answer) throw new Error("AI Assistant tidak mengembalikan jawaban.");
      setAnswer(body.answer);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "AI Assistant gagal menjawab.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <FeaturePageShell title="AI Disaster Assistant" onBack={onBack}>
      <section className="rounded-[20px] border border-[#FFF3C4] bg-[#FFF9E8] p-4 text-[12px] leading-5 text-[#172033]">
        KENTONG AI membantu menjawab panduan keselamatan. Keputusan evakuasi tetap
        mengacu pada pengumuman resmi PVMBG dan BPBD.
      </section>

      <section className="mt-4 rounded-[20px] border border-[#E5E7EB] bg-white p-4">
        <p className="text-[14px] leading-6 text-[#1F2937]">
          Halo! Saya KENTONG AI. Apa yang bisa saya bantu terkait status gunung
          api atau persiapan evakuasi?
        </p>
      </section>

      <section className="mt-4">
        <p className="text-[11px] font-semibold tracking-[0.275px] text-[#627188]">
          PERTANYAAN CEPAT
        </p>
        <div className="mt-2 space-y-2">
          {[
            "Apa yang harus dilakukan saat erupsi?",
            "Di mana lokasi pengungsian terdekat?",
            "Apa saja isi tas siaga?",
            "Bagaimana jika pengungsian penuh?",
          ].map((item) => (
            <button
              className="w-full rounded-[20px] border border-[#E5E7EB] bg-white px-4 py-3 text-left text-[14px] text-[#172033]"
              key={item}
              onClick={() => setQuestion(item)}
              type="button"
            >
              {item}
            </button>
          ))}
        </div>
      </section>

      <form className="mt-4 space-y-3" onSubmit={submit}>
        <textarea
          className="min-h-[96px] w-full resize-none rounded-[20px] border border-[#E5E7EB] bg-white p-4 text-[14px] outline-none"
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Tulis pertanyaan Anda..."
          required
          value={question}
        />
        <label className="flex gap-2 text-[12px] leading-5 text-[#627188]">
          <input
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            required
            type="checkbox"
          />
          Saya setuju pertanyaan diproses oleh provider AI eksternal.
        </label>
        <button
          className="h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033] disabled:opacity-60"
          disabled={loading || !consent || question.trim().length < 5}
          type="submit"
        >
          {loading ? "Memproses..." : "Kirim Pertanyaan"}
        </button>
      </form>

      {error && <ErrorState message={error} />}
      {answer && (
        <section className="mt-4 rounded-[20px] border border-[#E5E7EB] bg-white p-4 text-[13px] leading-6 text-[#1F2937]">
          {answer}
        </section>
      )}
    </FeaturePageShell>
  );
}

function BantuanScreen({
  onBack,
  onOpenFeature,
}: {
  onBack: () => void;
  onOpenFeature: (feature: CitizenFeatureKey) => void;
}) {
  const { data, loading, error, reload } = useApiData<{ needs: AidNeed[] }>(
    "/api/v1/aid-needs",
  );
  const firstNeed = data?.needs?.[0];
  const progress = firstNeed?.quantity
    ? Math.min(
        100,
        Math.round(
          ((firstNeed.allocated + firstNeed.fulfilled) /
            firstNeed.quantity) *
            100,
        ),
      )
    : 0;

  return (
    <FeaturePageShell title="Informasi Bantuan" onBack={onBack} onRefresh={reload}>
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && !firstNeed && (
        <EmptyState message="Belum ada kebutuhan bantuan yang tersedia." />
      )}

      {firstNeed && (
        <div className="space-y-4">
          <section className="overflow-hidden rounded-[20px] border border-[#E5E7EB] bg-white">
            <div className="relative h-[160px]">
              <Image
                alt="Relawan menyalurkan logistik bantuan bencana"
                className="object-cover"
                fill
                sizes="358px"
                src="/kentong/bantuan-logistik.png"
              />
            </div>
            <div className="p-4">
              <h2 className="text-[17px] font-bold text-[#172033]">
                {firstNeed.item}
              </h2>
              <p className="mt-1 text-[12px] leading-5 text-[#627188]">
                {firstNeed.description ?? "Belum ada deskripsi."}
              </p>
              <div className="mt-3 flex justify-between text-[12px]">
                <span className="font-semibold text-[#172033]">
                  Status Ketersediaan
                </span>
                <span className="font-semibold text-[#172033]">{progress}%</span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#F1F5F9]">
                <div
                  className="h-full rounded-full bg-[#16A34A]"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <button
                className="mt-4 h-[48px] w-full rounded-[16px] bg-[#F5B800] text-[14px] font-semibold text-[#172033]"
                onClick={() => onOpenFeature("laporan")}
                type="button"
              >
                Laporkan Kebutuhan Bantuan
              </button>
            </div>
          </section>

          <section>
            <h2 className="text-[17px] font-bold text-[#172033]">
              Rincian Bantuan Tersedia
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {data?.needs?.slice(0, 4).map((need) => (
                <article
                  className="rounded-[20px] border border-[#E5E7EB] bg-white p-4"
                  key={need.id}
                >
                  <span className="flex size-9 items-center justify-center rounded-[16px] bg-[#FFF3C4] text-[#172033]">
                    <Icon name="shield" size={20} />
                  </span>
                  <h3 className="mt-3 text-[15px] font-semibold text-[#172033]">
                    {need.item}
                  </h3>
                  <p className="mt-1 text-[12px] font-semibold text-[#166534]">
                    {need.quantity} {need.unit}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </FeaturePageShell>
  );
}

function EducationScreen({ onBack }: { onBack: () => void }) {
  const { data, loading, error, reload } = useApiData<{
    articles: EducationArticle[];
  }>("/api/v1/education");
  const [category, setCategory] = useState("Kesiapsiagaan");
  const categories = [
    "Kesiapsiagaan",
    "Sebelum Erupsi",
    "Saat Erupsi",
    "Setelah Erupsi",
    "Evakuasi",
    "Pemulihan",
  ];
  const articles = data?.articles ?? [];
  const filtered = articles.filter(
    (article) =>
      category === "Kesiapsiagaan" ||
      article.category.toLowerCase().includes(category.toLowerCase()),
  );
  const featured = filtered[0];

  return (
    <FeaturePageShell title="Edukasi Bencana" onBack={onBack} onRefresh={reload}>
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {!loading && !error && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 md:flex md:overflow-x-auto">
            {categories.map((item) => (
              <button
                className={`min-h-10 w-full rounded-full px-3 py-2 text-[11px] font-semibold md:w-auto md:shrink-0 md:px-4 ${
                  category === item
                    ? "bg-[#F5B800] text-[#172033]"
                    : "border border-[#E5E7EB] bg-white text-[#172033]"
                }`}
                key={item}
                onClick={() => setCategory(item)}
                type="button"
              >
                {item}
              </button>
            ))}
          </div>

          {featured ? (
            <article className="overflow-hidden rounded-[20px] border border-[#E5E7EB] bg-white">
              <div className="relative h-[176px]">
                <Image
                  alt="Ilustrasi distribusi bantuan"
                  className="object-cover"
                  fill
                  sizes="358px"
                  src="/kentong/bantuan-logistik.png"
                />
                <span className="absolute bottom-3 right-3 rounded-full bg-[#14243B]/70 px-2.5 py-1 text-[9px] font-semibold tracking-[0.08em] text-white">
                  ILUSTRASI
                </span>
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#FFF3C4] px-3 py-1 text-[11px] font-semibold text-[#172033]">
                    {featured.category}
                  </span>
                  <span className="text-[11px] text-[#627188]">
                    {formatRelativeTime(featured.publishedAt)}
                  </span>
                </div>
                <h2 className="mt-3 text-[20px] font-bold leading-7 text-[#172033]">
                  {featured.title}
                </h2>
                <p className="mt-2 text-[14px] leading-6 text-[#627188]">
                  {featured.content}
                </p>
              </div>
            </article>
          ) : (
            <EmptyState message="Belum ada artikel pada kategori ini." />
          )}

          {filtered.length > 1 && (
            <section>
              <h2 className="text-[17px] font-bold text-[#172033]">
                Artikel & Panduan Lainnya
              </h2>
              <div className="mt-3 space-y-3">
                {filtered.slice(1).map((article) => (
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
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </FeaturePageShell>
  );
}

function ProfileScreen({
  onBack,
  onLogout,
}: {
  onBack: () => void;
  onLogout: () => void;
}) {
  const auth = useApiData<{ user: AuthUser }>("/api/v1/auth/me");
  const summary = useApiData<CitizenSummary>("/api/v1/citizen/summary");
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string>();

  async function logout() {
    setLoggingOut(true);
    setError(undefined);
    try {
      await fetchJson("/api/v1/auth/logout", { method: "POST" });
      onLogout();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Keluarga akun gagal.",
      );
    } finally {
      setLoggingOut(false);
    }
  }

  const user = auth.data?.user;
  const latestConfirmation = summary.data?.latestConfirmation;

  return (
    <FeaturePageShell title="Profil Warga" onBack={onBack}>
      {auth.loading || summary.loading ? (
        <LoadingState />
      ) : (
        <div className="space-y-4">
          {(auth.error || summary.error || error) && (
            <ErrorState message={auth.error ?? summary.error ?? error ?? "Data gagal dimuat."} />
          )}
          {user && (
            <section className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-14 items-center justify-center rounded-full border-2 border-[#F5B800] bg-[#FFF9E8] text-[20px] font-bold text-[#172033]">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <div>
                  <h2 className="text-[18px] font-bold text-[#172033]">
                    {user.name}
                  </h2>
                  <p className="mt-1 text-[12px] text-[#627188]">{user.email}</p>
                </div>
              </div>
            </section>
          )}

          <section className="space-y-3">
            <div className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
              <span className="block text-[12px] text-[#627188]">Role Akun</span>
              <span className="mt-1 block text-[15px] font-semibold text-[#172033]">
                Warga
              </span>
            </div>
            <div className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
              <span className="block text-[12px] text-[#627188]">
                Wilayah Pemantauan
              </span>
              <span className="mt-1 block text-[15px] font-semibold text-[#172033]">
                {user?.districtCode ?? "Belum diatur"}
              </span>
            </div>
            <div className="rounded-[20px] border border-[#E5E7EB] bg-white p-4">
              <span className="block text-[12px] text-[#627188]">
                Riwayat Konfirmasi Keselamatan
              </span>
              <span className="mt-1 block text-[15px] font-semibold text-[#172033]">
                {latestConfirmation?.status === "SAFE"
                  ? "Sudah di Lokasi Aman"
                  : latestConfirmation?.status === "NEEDS_ASSISTANCE"
                    ? "Membutuhkan Bantuan"
                    : "Belum Terkonfirmasi"}
              </span>
            </div>
          </section>

          <button
            className="h-[48px] w-full rounded-[16px] border border-[#DC2626]/40 bg-white text-[14px] font-semibold text-[#DC2626] disabled:opacity-60"
            disabled={loggingOut}
            onClick={() => void logout()}
            type="button"
          >
            {loggingOut ? "Memproses..." : "Keluar Akun"}
          </button>
        </div>
      )}
    </FeaturePageShell>
  );
}

function NotificationScreen({ onBack }: { onBack: () => void }) {
  const { data, loading, error, reload } = useApiData<{
    notifications: NotificationItem[];
  }>("/api/v1/notifications");
  const pushSubscriptions = useApiData<{
    subscriptions: Array<{ id: string; platform: "WEB" | "ANDROID" | "IOS" }>;
  }>("/api/v1/push-subscriptions");
  const [markingId, setMarkingId] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState<string>();
  const [pushError, setPushError] = useState(false);

  async function getWebPushContext() {
    if (!("serviceWorker" in navigator) || !("Notification" in window)) {
      throw new Error("Browser ini belum mendukung notifikasi push.");
    }

    const config = await fetchJson<{
      config: {
        apiKey: string;
        authDomain: string;
        projectId: string;
        messagingSenderId: string;
        appId: string;
      };
      vapidKey: string;
    }>("/api/v1/push-subscriptions/config");
    const [appSdk, messagingSdk] = await Promise.all([
      import("@firebase/app"),
      import("@firebase/messaging"),
    ]);
    if (!(await messagingSdk.isSupported())) {
      throw new Error("Browser ini tidak mendukung Firebase Cloud Messaging.");
    }
    const app =
      appSdk.getApps().find((candidate) => candidate.name === "kentong-web") ??
      appSdk.initializeApp(config.config, "kentong-web");
    const messaging = messagingSdk.getMessaging(app);
    const serviceWorkerRegistration =
      await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    return {
      config,
      messaging,
      messagingSdk,
      serviceWorkerRegistration,
    };
  }

  async function enablePush() {
    setPushBusy(true);
    setPushError(false);
    setPushMessage(undefined);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Izin notifikasi tidak diberikan.");
      }
      const { config, messaging, messagingSdk, serviceWorkerRegistration } =
        await getWebPushContext();
      const token = await messagingSdk.getToken(messaging, {
        vapidKey: config.vapidKey,
        serviceWorkerRegistration,
      });
      if (!token) {
        throw new Error("Browser tidak memberikan token notifikasi.");
      }
      await fetchJson("/api/v1/push-subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, platform: "WEB" }),
      });
      setPushMessage("Notifikasi push aktif di perangkat ini.");
      pushSubscriptions.reload();
    } catch (requestError) {
      setPushError(true);
      setPushMessage(
        requestError instanceof Error
          ? requestError.message
          : "Notifikasi push gagal diaktifkan.",
      );
    } finally {
      setPushBusy(false);
    }
  }

  async function disablePush() {
    setPushBusy(true);
    setPushError(false);
    setPushMessage(undefined);
    try {
      if (Notification.permission !== "granted") {
        throw new Error("Izin notifikasi browser sudah tidak aktif.");
      }
      const { config, messaging, messagingSdk, serviceWorkerRegistration } =
        await getWebPushContext();
      const token = await messagingSdk.getToken(messaging, {
        vapidKey: config.vapidKey,
        serviceWorkerRegistration,
      });
      if (!token) {
        throw new Error("Token perangkat tidak ditemukan.");
      }
      await fetchJson("/api/v1/push-subscriptions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      await messagingSdk.deleteToken(messaging);
      setPushMessage("Notifikasi push dinonaktifkan di perangkat ini.");
      pushSubscriptions.reload();
    } catch (requestError) {
      setPushError(true);
      setPushMessage(
        requestError instanceof Error
          ? requestError.message
          : "Notifikasi push gagal dinonaktifkan.",
      );
    } finally {
      setPushBusy(false);
    }
  }

  async function markRead(id: string) {
    setMarkingId(id);
    setMessage(undefined);
    try {
      await fetchJson(`/api/v1/notifications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      setMessage("Notifikasi ditandai dibaca.");
      reload();
    } catch (requestError) {
      setMessage(
        requestError instanceof Error
          ? requestError.message
          : "Notifikasi gagal ditandai dibaca.",
      );
    } finally {
      setMarkingId(undefined);
    }
  }

  return (
    <FeaturePageShell title="Notifikasi" onBack={onBack} onRefresh={reload}>
      {loading && <LoadingState />}
      {error && <ErrorState message={error} />}
      {message && (
        <p
          className={`mb-3 rounded-[12px] px-3 py-2 text-[12px] ${
            message.includes("ditandai")
              ? "bg-[#DCFCE7] text-[#166534]"
              : "bg-[#FEE2E2] text-[#DC2626]"
          }`}
          role="alert"
        >
          {message}
        </p>
      )}
      <section className="mb-4 rounded-[20px] border border-[#E5E7EB] bg-white p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#FFF3C4] text-[#172033]">
            <Icon name="bell" size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[14px] font-semibold text-[#172033]">
              Notifikasi perangkat
            </h2>
            <p className="mt-1 text-[12px] leading-5 text-[#627188]">
              {pushSubscriptions.loading
                ? "Memeriksa status perangkat..."
                : `${pushSubscriptions.data?.subscriptions?.filter((item) => item.platform === "WEB").length ?? 0} perangkat web terdaftar`}
            </p>
            {pushSubscriptions.error && (
              <p className="mt-1 text-[11px] text-[#DC2626]" role="alert">
                {pushSubscriptions.error}
              </p>
            )}
            {pushMessage && (
              <p
                className={`mt-2 text-[12px] ${
                  pushError ? "text-[#DC2626]" : "text-[#166534]"
                }`}
                role={pushError ? "alert" : "status"}
              >
                {pushMessage}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                className="rounded-full bg-[#172033] px-3 py-2 text-[11px] font-semibold text-white disabled:opacity-60"
                disabled={pushBusy || pushSubscriptions.loading}
                onClick={() => void enablePush()}
                type="button"
              >
                {pushBusy ? "Memproses..." : "Aktifkan di perangkat ini"}
              </button>
              <button
                className="rounded-full border border-[#E5E7EB] px-3 py-2 text-[11px] font-semibold text-[#627188] disabled:opacity-60"
                disabled={pushBusy || pushSubscriptions.loading}
                onClick={() => void disablePush()}
                type="button"
              >
                Nonaktifkan di perangkat ini
              </button>
            </div>
          </div>
        </div>
      </section>

      {!loading && !error && (
        <div className="space-y-3">
          {data?.notifications?.length ? (
            data.notifications.map((notification) => (
              <article
                className={`rounded-[20px] border p-4 ${
                  notification.status === "READ"
                    ? "border-[#E5E7EB] bg-white"
                    : "border-[#F5B800] bg-[#FFF9E8]"
                }`}
                key={notification.id}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#172033]">
                      {notification.title}
                    </h2>
                    <p className="mt-1 text-[12px] leading-5 text-[#627188]">
                      {notification.body}
                    </p>
                    <p className="mt-2 text-[11px] text-[#627188]">
                      {formatRelativeTime(notification.createdAt)}
                    </p>
                  </div>
                  {notification.status !== "READ" && (
                    <button
                      className="shrink-0 rounded-full bg-[#172033] px-3 py-2 text-[11px] font-semibold text-white disabled:opacity-60"
                      disabled={markingId === notification.id}
                      onClick={() => void markRead(notification.id)}
                      type="button"
                    >
                      {markingId === notification.id ? "..." : "Tandai dibaca"}
                    </button>
                  )}
                </div>
              </article>
            ))
          ) : (
            <EmptyState message="Belum ada notifikasi." />
          )}
        </div>
      )}
    </FeaturePageShell>
  );
}

export function CitizenFeatureScreen({
  feature,
  onBack,
  onOpenFeature,
  name,
  onLogout,
}: {
  feature: CitizenFeatureKey;
  onBack: () => void;
  onOpenFeature: (feature: CitizenFeatureKey) => void;
  name: string;
  onLogout: () => void;
}) {
  let content: ReactNode;
  switch (feature) {
    case "peringatan":
      content = (
        <PeringatanScreen
          onBack={onBack}
          onOpenFeature={onOpenFeature}
        />
      );
      break;
    case "peta":
      content = (
        <PetaScreen onBack={onBack} onOpenFeature={onOpenFeature} />
      );
      break;
    case "evakuasi":
      content = (
        <EvakuasiScreen
          onBack={onBack}
          onOpenFeature={onOpenFeature}
        />
      );
      break;
    case "keselamatan":
      content = <KeselamatanScreen name={name} onBack={onBack} />;
      break;
    case "laporan":
      content = <ReportScreen onBack={onBack} />;
      break;
    case "ai":
      content = <AiScreen onBack={onBack} />;
      break;
    case "bantuan":
      content = (
        <BantuanScreen
          onBack={onBack}
          onOpenFeature={onOpenFeature}
        />
      );
      break;
    case "edukasi":
      content = <EducationScreen onBack={onBack} />;
      break;
    case "profil":
      content = (
        <ProfileScreen onBack={onBack} onLogout={onLogout} />
      );
      break;
    case "notifikasi":
      content = <NotificationScreen onBack={onBack} />;
      break;
  }

  return (
    <FeatureNavContext.Provider
      value={{
        activeFeature: feature,
        onHome: onBack,
        onOpenFeature,
      }}
    >
      {content}
    </FeatureNavContext.Provider>
  );
}
