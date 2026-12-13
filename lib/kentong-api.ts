import {
  AlertLevel,
  Prisma,
  UserRole,
  type AidDistribution,
} from "@prisma/client";
import { z } from "zod";
import { getCurrentUser, type AuthUser } from "@/lib/auth";
import { isSameOriginRequest, parseJson } from "@/lib/api-utils";
import { answerDisasterQuestion } from "@/lib/ai-assistant";
import { buildVolcanoMonitoringCards } from "@/lib/magma/monitoring";
import { getMagmaApiBaseUrl } from "@/lib/magma/client";
import { magmaSyncEndpoints } from "@/lib/magma/sync";
import {
  volcanoActivityStatusFromRecord,
  volcanoCoordinateFromRecord,
  volcanoNameFromRecord,
} from "@/lib/magma/volcano";
import { getPrisma } from "@/lib/prisma";
import { MAX_EDUCATION_ARTICLE_IMAGES } from "@/lib/education";
import { getFirebaseWebConfig } from "@/lib/notifications";
import { profileLocationSchema } from "@/lib/profile-location";
import { reserveMagmaRequest } from "@/lib/magma/rate-limit";
import {
  calculateWarehouseStock,
  MAX_WAREHOUSE_STOCK,
  validateWarehouseReservation,
} from "@/lib/warehouse";
import {
  MAX_REPORT_ATTACHMENT_BYTES,
  MAX_REPORT_ATTACHMENT_COUNT,
  MAX_REPORT_UPLOAD_BYTES,
  validateReportImage,
} from "@/lib/report-upload";

const prisma = () => getPrisma();
const knownMagmaEndpoints = new Set<string>(
  magmaSyncEndpoints.map(([, path]) => path),
);
const alertSourceEndpoints = new Set([
  "/api/v2/volcano/list/status",
  "/api/v2/volcano/list/status-date",
  "/api/v2/volcano/ven?page=1",
  "/api/v2/volcano/ven/latest",
  "/api/v2/volcano/vona?page=1",
  "/api/v2/volcano/vona/latest",
]);

const coordinate = z.number();
const position = z
  .array(coordinate)
  .min(2)
  .max(3)
  .refine((value) => value[0] >= -180 && value[0] <= 180)
  .refine((value) => value[1] >= -90 && value[1] <= 90);
const ring = z
  .array(position)
  .min(4)
  .refine((coordinates) => {
    const first = coordinates[0];
    const last = coordinates[coordinates.length - 1];
    return first[0] === last[0] && first[1] === last[1];
  }, "Cincin GeoJSON harus tertutup.");
const polygonCoordinates = z.array(ring).min(1).max(1000);
const polygonGeometry = z.object({
  type: z.literal("Polygon"),
  coordinates: polygonCoordinates,
});
const multiPolygonGeometry = z.object({
  type: z.literal("MultiPolygon"),
  coordinates: z.array(polygonCoordinates).min(1).max(1000),
});
const geometrySchema = z
  .union([polygonGeometry, multiPolygonGeometry])
  .superRefine((geometry, context) => {
    if (JSON.stringify(geometry).length > 2_000_000) {
      context.addIssue({
        code: "custom",
        message: "GeoJSON zona melebihi ukuran maksimum.",
      });
    }
  });

const zoneSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    volcanoCode: z.string().trim().min(1).max(30),
    geometryGeoJson: geometrySchema,
    sourceAuthority: z.string().trim().min(2).max(160),
    sourceTitle: z.string().trim().min(2).max(200),
    sourceUrl: z.string().url().refine(isGovernmentSource),
    sourceIssuedAt: z.coerce.date().optional(),
    sourceExpiresAt: z.coerce.date().optional(),
  })
  .strict()
  .refine(
    (value) =>
      !value.sourceIssuedAt ||
      !value.sourceExpiresAt ||
      value.sourceExpiresAt > value.sourceIssuedAt,
    { message: "Masa berlaku sumber zona harus setelah waktu penerbitan." },
  );

const evacuationPointSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    address: z.string().trim().min(2).max(500),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    capacity: z.number().int().positive().max(1_000_000),
    status: z.enum(["OPEN", "FULL", "CLOSED"]).optional(),
    contact: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

function isGovernmentSource(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "go.id" || url.hostname.endsWith(".go.id"))
    );
  } catch {
    return false;
  }
}

const reportSchema = z
  .object({
    type: z.enum(["EMERGENCY", "CONDITION", "AID_REQUEST"]),
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(5).max(10_000),
    urgency: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM"),
    locationDescription: z.string().trim().max(500).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    mediaUrls: z
      .array(z.string().url().refine((value) => value.startsWith("https://")))
      .max(10)
      .default([]),
    volcanoCode: z.string().trim().max(30).optional(),
    locationConsent: z.boolean().default(false),
  })
  .strict()
  .superRefine((value, context) => {
    if ((value.latitude === undefined) !== (value.longitude === undefined)) {
      context.addIssue({
        code: "custom",
        message: "Latitude dan longitude harus diisi bersama.",
      });
    }
    if (
      (value.latitude !== undefined || value.longitude !== undefined) &&
      !value.locationConsent
    ) {
      context.addIssue({
        code: "custom",
        message: "locationConsent: true wajib saat mengirim koordinat.",
        path: ["locationConsent"],
      });
    }
  })
  .transform(({ locationConsent, ...data }) => {
    void locationConsent;
    return data;
  });

type ParsedReportMultipart =
  | {
      data: z.infer<typeof reportSchema>;
      attachments: Array<{
        contentType: string;
        data: Uint8Array<ArrayBuffer>;
      }>;
    }
  | { response: Response };

async function parseReportMultipart(
  request: Request,
): Promise<ParsedReportMultipart> {
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isFinite(contentLength) || contentLength < 1) {
    return {
      response: Response.json(
        { message: "Content-Length diperlukan untuk upload foto laporan." },
        { status: 411 },
      ),
    } as const;
  }
  if (contentLength > MAX_REPORT_UPLOAD_BYTES) {
    return {
      response: Response.json(
        { message: "Ukuran seluruh upload laporan maksimal 13 MB." },
        { status: 413 },
      ),
    } as const;
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return {
      response: Response.json(
        { message: "Form upload laporan tidak valid." },
        { status: 400 },
      ),
    } as const;
  }

  const stringValue = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" && value !== "" ? value : undefined;
  };
  const latitude = stringValue("latitude");
  const longitude = stringValue("longitude");
  const input = {
    type: stringValue("type"),
    title: stringValue("title"),
    description: stringValue("description"),
    urgency: stringValue("urgency") ?? "MEDIUM",
    locationDescription: stringValue("locationDescription"),
    ...(latitude !== undefined ? { latitude: Number(latitude) } : {}),
    ...(longitude !== undefined ? { longitude: Number(longitude) } : {}),
    volcanoCode: stringValue("volcanoCode"),
    locationConsent: stringValue("locationConsent") === "true",
  };
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) {
    return {
      response: Response.json(
        {
          message: "Validasi gagal.",
          issues: parsed.error.issues.map(({ code, path, message }) => ({
            code,
            path,
            message,
          })),
        },
        { status: 422 },
      ),
    } as const;
  }

  const entries = formData.getAll("attachments");
  if (
    entries.length > MAX_REPORT_ATTACHMENT_COUNT ||
    entries.some((entry) => typeof entry === "string")
  ) {
    return {
      response: Response.json(
        { message: "Maksimal tiga foto bukti dapat diunggah." },
        { status: 422 },
      ),
    } as const;
  }

  const attachments: Array<{
    contentType: string;
    data: Uint8Array<ArrayBuffer>;
  }> = [];
  let totalBytes = 0;
  for (const entry of entries) {
    if (typeof entry === "string") {
      return {
        response: Response.json(
          { message: "Field foto laporan harus berupa berkas." },
          { status: 422 },
        ),
      } as const;
    }
    const file = entry;
    totalBytes += file.size;
    if (totalBytes > MAX_REPORT_UPLOAD_BYTES) {
      return {
        response: Response.json(
          { message: "Ukuran seluruh upload laporan maksimal 13 MB." },
          { status: 413 },
        ),
      } as const;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const validationError = validateReportImage(file.type, bytes);
    if (validationError) {
      return {
        response: Response.json({ message: validationError }, { status: 422 }),
      } as const;
    }
    attachments.push({
      contentType: file.type,
      data: new Uint8Array(bytes),
    });
  }

  return { data: parsed.data, attachments } as const;
}

const alertSchema = z
  .object({
    volcanoCode: z.string().trim().min(1).max(30),
    sourceEndpoint: z.string().min(1),
    sourceHash: z.string().regex(/^[a-f0-9]{64}$/i),
    officialSourceUrl: z.string().url().refine(isGovernmentSource),
    officialRecommendation: z.string().trim().min(5).max(10_000),
    title: z.string().trim().min(3).max(160),
    body: z.string().trim().min(5).max(4000),
    level: z.nativeEnum(AlertLevel),
  })
  .strict();

const aidNeedSchema = z
  .object({
    item: z.string().trim().min(2).max(120),
    description: z.string().trim().max(3000).optional(),
    quantity: z.number().int().positive().max(1_000_000),
    unit: z.string().trim().min(1).max(40),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
    district: z.string().trim().max(120).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.latitude === undefined) === (value.longitude === undefined),
    { message: "Latitude dan longitude harus diisi bersama." },
  );

const warehouseItemSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    unit: z.string().trim().min(1).max(40),
    quantity: z.number().int().min(0).max(MAX_WAREHOUSE_STOCK).default(0),
    reorderLevel: z.number().int().min(0).max(MAX_WAREHOUSE_STOCK).default(0),
    location: z.string().trim().max(160).optional(),
  })
  .strict();
const warehouseMovementSchema = z
  .object({
    type: z.enum(["INBOUND", "OUTBOUND"]),
    quantity: z.number().int().positive().max(MAX_WAREHOUSE_STOCK),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const recoverySchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(5).max(5000),
    type: z.enum(["REHABILITATION", "RECONSTRUCTION", "PSYCHOSOCIAL", "EDUCATION"]),
    status: z.enum(["PLANNED", "IN_PROGRESS", "BLOCKED", "COMPLETED"]).optional(),
    progress: z.number().int().min(0).max(100).optional(),
    district: z.string().trim().max(120).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    startsAt: z.coerce.date().optional(),
    targetAt: z.coerce.date().optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.latitude === undefined) === (value.longitude === undefined),
    { message: "Latitude dan longitude harus diisi bersama." },
  );

const educationSchema = z
  .object({
    title: z.string().trim().min(3).max(180),
    category: z.string().trim().min(2).max(80),
    content: z.string().trim().min(10).max(20_000),
    sourceUrl: z
      .string()
      .url()
      .refine((value) => value.startsWith("https://"))
      .optional(),
    published: z.boolean().default(false),
  })
  .strict();

const MAX_EDUCATION_IMAGE_REQUEST_BYTES = MAX_REPORT_UPLOAD_BYTES + 64 * 1024;

async function parseEducationMultipart<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<
  | {
      data: z.output<T>;
      images?: Array<{
        contentType: string;
        data: Uint8Array<ArrayBuffer>;
        position: number;
      }>;
    }
  | { response: Response }
> {
  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_EDUCATION_IMAGE_REQUEST_BYTES
  ) {
    return {
      response: Response.json(
        { message: "Ukuran total gambar edukasi melebihi batas." },
        { status: 413 },
      ),
    };
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return {
      response: Response.json(
        { message: "Form artikel edukasi tidak valid." },
        { status: 400 },
      ),
    };
  }

  const stringValue = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" && value !== "" ? value : undefined;
  };
  const published = stringValue("published");
  const input = {
    title: stringValue("title"),
    category: stringValue("category"),
    content: stringValue("content"),
    ...(stringValue("sourceUrl")
      ? { sourceUrl: stringValue("sourceUrl") }
      : {}),
    ...(published !== undefined
      ? {
          published:
            published === "true"
              ? true
              : published === "false"
                ? false
                : published,
        }
      : {}),
  };
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      response: Response.json(
        {
          message: "Validasi gagal.",
          issues: parsed.error.issues.map(({ code, path, message }) => ({
            code,
            path,
            message,
          })),
        },
        { status: 422 },
      ),
    };
  }

  const imageFiles: File[] = [];
  for (const entry of [
    ...formData.getAll("images"),
    ...formData.getAll("image"),
  ]) {
    if (typeof entry === "string") {
      return {
        response: Response.json(
          { message: "Field gambar harus berupa berkas." },
          { status: 422 },
        ),
      };
    }
    imageFiles.push(entry);
  }
  if (imageFiles.length === 0) return { data: parsed.data };
  if (imageFiles.length > MAX_EDUCATION_ARTICLE_IMAGES) {
    return {
      response: Response.json(
        {
          message: `Maksimal ${MAX_EDUCATION_ARTICLE_IMAGES} gambar per artikel.`,
        },
        { status: 422 },
      ),
    };
  }
  const totalImageBytes = imageFiles.reduce(
    (total, file) => total + file.size,
    0,
  );
  if (totalImageBytes > MAX_REPORT_UPLOAD_BYTES) {
    return {
      response: Response.json(
        { message: "Total ukuran gambar edukasi terlalu besar." },
        { status: 413 },
      ),
    };
  }

  const images: Array<{
    contentType: string;
    data: Uint8Array<ArrayBuffer>;
    position: number;
  }> = [];
  for (const [position, imageFile] of imageFiles.entries()) {
    if (imageFile.size > MAX_REPORT_ATTACHMENT_BYTES) {
      return {
        response: Response.json(
          { message: "Ukuran setiap gambar edukasi maksimal 4 MB." },
          { status: 413 },
        ),
      };
    }

    const bytes = new Uint8Array(await imageFile.arrayBuffer());
    const validationError = validateReportImage(imageFile.type, bytes);
    if (validationError) {
      return {
        response: Response.json({ message: validationError }, { status: 422 }),
      };
    }
    images.push({ contentType: imageFile.type, data: bytes, position });
  }

  return { data: parsed.data, images };
}

function educationImageUrl(articleId: string, imageId: string) {
  return `/api/v1/education/${encodeURIComponent(articleId)}/image/${encodeURIComponent(imageId)}`;
}

const pushSubscriptionSchema = z
  .object({
    token: z.string().trim().min(20).max(4096).regex(/^\S+$/),
    platform: z.enum(["WEB", "ANDROID", "IOS"]).default("WEB"),
  })
  .strict();

type AuthResult = { user: AuthUser } | { response: Response };

async function authenticate(
  request: Request,
  role?: UserRole,
): Promise<AuthResult> {
  const user = await getCurrentUser(request);
  if (!user) {
    return {
      response: Response.json(
        { message: "Autentikasi diperlukan." },
        { status: 401 },
      ),
    };
  }
  if (role && user.role !== role) {
    return {
      response: Response.json(
        { message: "Akses hanya tersedia untuk instansi." },
        { status: 403 },
      ),
    };
  }
  return { user };
}

async function audit(
  actorId: string,
  action: string,
  entity: string,
  entityId?: string,
  details?: Prisma.InputJsonValue,
) {
  await prisma().auditLog.create({
    data: { actorId, action, entity, entityId, details },
  });
}

function notFound() {
  return Response.json({ message: "Resource tidak ditemukan." }, { status: 404 });
}

function conflict(message: string) {
  return Response.json({ message }, { status: 409 });
}

function knownVolcanoCode(code: string) {
  return prisma().volcano.findFirst({
    where: {
      code,
      lastFetchedAt: { gt: new Date(Date.now() - 60 * 60 * 1000) },
    },
    select: { code: true },
  });
}

async function validateGeometry(geometry: z.infer<typeof geometrySchema>) {
  const serialized = JSON.stringify(geometry);
  const result = await prisma().$queryRaw<
    { valid: boolean; reason: string; geometryType: string }[]
  >`
    SELECT
      ST_IsValid(shape) AS valid,
      ST_IsValidReason(shape) AS reason,
      GeometryType(shape) AS "geometryType"
    FROM (
      SELECT ST_SetSRID(ST_GeomFromGeoJSON(${serialized}), 4326) AS shape
    ) AS source
  `.catch((error: unknown) => {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2010"
    ) {
      return [];
    }
    throw error;
  });
  const shape = result[0];
  return shape &&
    shape.valid &&
    ["POLYGON", "MULTIPOLYGON"].includes(shape.geometryType)
    ? null
    : shape?.reason ?? "GeoJSON tidak valid.";
}

async function createAlertRecipients(alertId: string, volcanoCode: string) {
  return prisma().$queryRaw<{ id: string }[]>`
    SELECT DISTINCT u."id"
    FROM "User" AS u
    WHERE u."role" = 'CITIZEN'
      AND u."isActive" = TRUE
      AND u."latitude" IS NOT NULL
      AND u."longitude" IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM "HazardZone" AS z
        WHERE z."volcanoCode" = ${volcanoCode}
          AND z."status" = 'ACTIVE'
          AND z."verifiedById" IS NOT NULL
          AND (z."sourceExpiresAt" IS NULL OR z."sourceExpiresAt" > CURRENT_TIMESTAMP)
          AND ST_Covers(
            ST_SetSRID(ST_GeomFromGeoJSON(z."geometryGeoJson"::text), 4326),
            ST_SetSRID(ST_MakePoint(u."longitude", u."latitude"), 4326)
          )
      )
  `;
}

async function verifyAlertSource(
  volcanoCode: string,
  endpoint: string,
  sourceHash: string,
) {
  if (!alertSourceEndpoints.has(endpoint)) return false;
  if (!(await knownVolcanoCode(volcanoCode))) return false;
  const current = await prisma().magmaResource.findUnique({
    where: { endpoint_resourceKey: { endpoint, resourceKey: "snapshot" } },
    select: { contentHash: true, lastFetchedAt: true },
  });
  return Boolean(
    current?.contentHash === sourceHash &&
      current.lastFetchedAt.getTime() > Date.now() - 60 * 60 * 1000,
  );
}

async function containsOfficialRecommendation(
  endpoint: string,
  sourceHash: string,
  recommendation: string,
  sourceUrl: string,
) {
  const current = await prisma().magmaResource.findFirst({
    where: { endpoint, resourceKey: "snapshot", contentHash: sourceHash },
    select: { payload: true, lastFetchedAt: true },
  });
  if (
    !current ||
    current.lastFetchedAt.getTime() <= Date.now() - 60 * 60 * 1000
  ) {
    return false;
  }
  const normalize = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();
  const strings: string[] = [];
  const collectStrings = (value: unknown) => {
    if (typeof value === "string") {
      strings.push(value);
    } else if (Array.isArray(value)) {
      value.forEach(collectStrings);
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(collectStrings);
    }
  };
  collectStrings(current.payload);
  return (
    strings.some((value) =>
      normalize(value).includes(normalize(recommendation)),
    ) &&
    strings.some((value) => value.includes(sourceUrl))
  );
}

async function getPublicEvacuationPoints() {
  const points = await prisma().evacuationPoint.findMany({
    where: { status: { not: "CLOSED" } },
    include: { stays: { where: { checkedOutAt: null }, select: { persons: true } } },
    orderBy: { name: "asc" },
  });
  return points.map((point) => {
    const occupancy = point.stays.reduce(
      (sum, stay) => sum + stay.persons,
      0,
    );
    return {
      id: point.id,
      name: point.name,
      address: point.address,
      latitude: point.latitude,
      longitude: point.longitude,
      capacity: point.capacity,
      status: point.status,
      contact: point.contact,
      occupancy,
      availableCapacity: Math.max(0, point.capacity - occupancy),
    };
  });
}

async function getMagmaResources(request: Request) {
  const endpoint = new URL(request.url).searchParams.get("endpoint");
  if (endpoint && !knownMagmaEndpoints.has(endpoint)) {
    return Response.json({ message: "Endpoint MAGMA tidak terdaftar." }, { status: 400 });
  }

  if (endpoint) {
    const resource = await prisma().magmaResource.findUnique({
      where: { endpoint_resourceKey: { endpoint, resourceKey: "snapshot" } },
    });
    if (!resource) return notFound();
    return Response.json({
      ...resource,
      stale: Date.now() - resource.lastFetchedAt.getTime() > 60 * 60 * 1000,
    });
  }

  const resources = await prisma().magmaResource.findMany({
    select: { endpoint: true, contentHash: true, sourceUpdatedAt: true, lastFetchedAt: true },
    orderBy: { endpoint: "asc" },
  });
  return Response.json({ resources });
}

async function getMagmaChanges(request: Request) {
  const params = new URL(request.url).searchParams;
  const endpoint = params.get("endpoint");
  if (endpoint && !knownMagmaEndpoints.has(endpoint)) {
    return Response.json({ message: "Endpoint MAGMA tidak terdaftar." }, { status: 400 });
  }
  const limit = Math.min(100, Math.max(1, Number(params.get("limit")) || 25));
  const versions = await prisma().magmaResourceVersion.findMany({
    where: endpoint ? { endpoint } : undefined,
    orderBy: { observedAt: "desc" },
    take: limit,
  });
  return Response.json({ versions });
}

async function getMagmaGeohazardLayers() {
  try {
    const baseUrl = getMagmaApiBaseUrl();
    await reserveMagmaRequest();
    const response = await fetch(
      `${baseUrl}/api/public/geohazard/map-layer/layers`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (!response.ok) {
      const headers = new Headers();
      const retryAfter = response.headers.get("Retry-After");
      if (retryAfter) headers.set("Retry-After", retryAfter);
      return Response.json(
        { message: `MAGMA publik membalas HTTP ${response.status}.` },
        { status: response.status === 429 ? 429 : 502, headers },
      );
    }

    const parsed = z
      .object({
        success: z.literal(true),
        data: z.object({
          workspaces: z.array(z.string()),
          layers: z.array(z.unknown()),
        }),
      })
      .safeParse(await response.json());
    if (!parsed.success) {
      return Response.json(
        { message: "Respons katalog layer geohazard MAGMA tidak sesuai format." },
        { status: 502 },
      );
    }

    return Response.json({
      source: "MAGMA_ESDM_PUBLIC_GEOHAZARD_WMS",
      fetchedAt: new Date().toISOString(),
      ...parsed.data.data,
    });
  } catch (error) {
    return Response.json(
      {
        message:
          error instanceof Error
            ? `Katalog geohazard MAGMA tidak dapat diakses: ${error.message}`
            : "Katalog geohazard MAGMA tidak dapat diakses.",
      },
      { status: 503 },
    );
  }
}

async function getVolcanoMonitoring() {
  const database = prisma();
  const volcanoVarEndpoint = "/api/v2/volcano/var";
  const [volcanoResource, statusDateResource, eruptionResource, versions] =
    await Promise.all([
      database.magmaResource.findUnique({
        where: {
          endpoint_resourceKey: {
            endpoint: volcanoVarEndpoint,
            resourceKey: "snapshot",
          },
        },
      }),
      database.magmaResource.findUnique({
        where: {
          endpoint_resourceKey: {
            endpoint: "/api/v2/volcano/list/status-date",
            resourceKey: "snapshot",
          },
        },
      }),
      database.magmaResource.findUnique({
        where: {
          endpoint_resourceKey: {
            endpoint: "/api/v2/volcano/ven/latest",
            resourceKey: "snapshot",
          },
        },
      }),
      database.magmaResourceVersion.findMany({
        where: { endpoint: volcanoVarEndpoint, resourceKey: "snapshot" },
        orderBy: { observedAt: "desc" },
        take: 2,
      }),
    ]);

  return Response.json({
    volcanoes: buildVolcanoMonitoringCards(
      volcanoResource?.payload,
      statusDateResource?.payload,
      eruptionResource?.payload,
      versions[1]?.payload,
    ),
  });
}

async function activateAlert(alertId: string, actor: AuthUser) {
  const alert = await prisma().alert.findUnique({ where: { id: alertId } });
  if (!alert) return notFound();
  if (alert.status !== "DRAFT") return conflict("Peringatan bukan berstatus DRAFT.");
  if (
    !(await verifyAlertSource(
      alert.volcanoCode,
      alert.sourceEndpoint,
      alert.sourceHash,
    ))
  ) {
    return Response.json(
      { message: "Sumber MAGMA tidak lagi tersedia atau kode gunung tidak dikenal." },
      { status: 422 },
    );
  }

  const zones = await prisma().hazardZone.findMany({
    where: {
      volcanoCode: alert.volcanoCode,
      status: "ACTIVE",
      verifiedById: { not: null },
      OR: [{ sourceExpiresAt: null }, { sourceExpiresAt: { gt: new Date() } }],
    },
    select: { id: true },
  });
  if (zones.length === 0) {
    return conflict("Tidak ada zona bahaya resmi yang aktif untuk gunung ini.");
  }

  const recipients = await createAlertRecipients(alert.id, alert.volcanoCode);
  const activation = await prisma().$transaction(async (transaction) => {
    const updated = await transaction.alert.updateMany({
      where: { id: alert.id, status: "DRAFT" },
      data: { status: "ACTIVE", activatedAt: new Date() },
    });
    if (updated.count !== 1) return null;

    await transaction.alertRecipient.createMany({
      data: recipients.map(({ id }) => ({ alertId: alert.id, userId: id })),
      skipDuplicates: true,
    });
    await transaction.notification.createMany({
      data: recipients.map(({ id }) => ({
        userId: id,
        alertId: alert.id,
        title: alert.title,
        body: alert.body,
      })),
    });
    await transaction.auditLog.create({
      data: {
        actorId: actor.id,
        action: "ACTIVATE",
        entity: "Alert",
        entityId: alert.id,
        details: { recipientCount: recipients.length },
      },
    });
    return { recipientCount: recipients.length };
  });

  if (!activation) return conflict("Peringatan telah diaktifkan oleh permintaan lain.");
  return Response.json({ alertId: alert.id, ...activation });
}

async function handleGet(request: Request, path: string[]): Promise<Response> {
  const route = path.join("/");

  if (route === "magma/location") {
    const url = new URL(request.url);
    const latitude = Number(url.searchParams.get("lat"));
    const longitude = Number(url.searchParams.get("lng"));
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return Response.json(
        { message: "Parameter lat dan lng harus berupa koordinat valid." },
        { status: 400 },
      );
    }

    try {
      const baseUrl = getMagmaApiBaseUrl();
      await reserveMagmaRequest();
      const response = await fetch(
        `${baseUrl}/api/public/geohazard/my-location?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`,
        {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) {
        const headers = new Headers();
        const retryAfter = response.headers.get("Retry-After");
        if (retryAfter) headers.set("Retry-After", retryAfter);
        return Response.json(
          {
            message: `MAGMA publik membalas HTTP ${response.status}.`,
          },
          {
            status: response.status === 429 ? 429 : 502,
            headers,
          },
        );
      }
      const payload = await response.json();
      return Response.json({
        source: "MAGMA_ESDM_PUBLIC_LOCATION",
        fetchedAt: new Date().toISOString(),
        payload,
      });
    } catch (error) {
      return Response.json(
        {
          message:
            error instanceof Error
              ? `MAGMA publik tidak dapat diakses: ${error.message}`
              : "MAGMA publik tidak dapat diakses.",
        },
        { status: 503 },
      );
    }
  }

  if (route === "magma/resources") return getMagmaResources(request);
  if (route === "magma/changes") return getMagmaChanges(request);
  if (route === "magma/geohazard/layers") return getMagmaGeohazardLayers();
  if (route === "volcanoes/monitoring") return getVolcanoMonitoring();
  if (route === "volcanoes") {
    const volcanoes = await prisma().volcano.findMany({ orderBy: { name: "asc" } });
    return Response.json({
      volcanoes: volcanoes.map((volcano) => ({
        ...volcano,
        name:
          volcano.name === volcano.code
            ? volcanoNameFromRecord(volcano.sourcePayload) ?? volcano.name
            : volcano.name,
        latitude:
          volcano.latitude ??
          volcanoCoordinateFromRecord(volcano.sourcePayload, "ga_lat_gapi"),
        longitude:
          volcano.longitude ??
          volcanoCoordinateFromRecord(volcano.sourcePayload, "ga_lon_gapi"),
        activityStatus:
          volcano.activityStatus ??
          volcanoActivityStatusFromRecord(volcano.sourcePayload),
      })),
    });
  }
  if (route === "hazard-zones") {
    const user = await getCurrentUser(request);
    const agencyView = user?.role === "AGENCY";
    const zones = await prisma().hazardZone.findMany({
      where: agencyView
        ? undefined
        : {
            status: "ACTIVE",
            OR: [{ sourceExpiresAt: null }, { sourceExpiresAt: { gt: new Date() } }],
          },
      orderBy: { createdAt: "desc" },
    });
    return Response.json({
      zones: zones.map((zone) => ({
        id: zone.id,
        name: zone.name,
        volcanoCode: zone.volcanoCode,
        geometryGeoJson: zone.geometryGeoJson,
        sourceAuthority: zone.sourceAuthority,
        sourceTitle: zone.sourceTitle,
        sourceUrl: zone.sourceUrl,
        sourceIssuedAt: zone.sourceIssuedAt,
        sourceExpiresAt: zone.sourceExpiresAt,
        status: zone.status,
        verifiedAt: zone.verifiedAt,
        createdAt: zone.createdAt,
        updatedAt: zone.updatedAt,
      })),
    });
  }
  if (route === "evacuation-points") {
    return Response.json({ points: await getPublicEvacuationPoints() });
  }
  if (route === "alerts") {
    const user = await getCurrentUser(request);
    const alerts = await prisma().alert.findMany({
      where: user?.role === "AGENCY" ? undefined : { status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
    });
    return Response.json({
      alerts: alerts.map((alert) => ({
        id: alert.id,
        volcanoCode: alert.volcanoCode,
        sourceEndpoint: alert.sourceEndpoint,
        officialSourceUrl: alert.officialSourceUrl,
        officialRecommendation: alert.officialRecommendation,
        title: alert.title,
        body: alert.body,
        level: alert.level,
        status: alert.status,
        activatedAt: alert.activatedAt,
        closedAt: alert.closedAt,
        createdAt: alert.createdAt,
        updatedAt: alert.updatedAt,
      })),
    });
  }
  if (route === "reports") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const reports = await prisma().citizenReport.findMany({
      where: auth.user.role === "AGENCY" ? undefined : { authorId: auth.user.id },
      include: {
        attachments: {
          select: { id: true, contentType: true, createdAt: true },
        },
        ...(auth.user.role === "AGENCY"
          ? { aidNeed: { select: { id: true } } }
          : {}),
      },
      orderBy: { createdAt: "desc" },
    });
    return Response.json({ reports });
  }
  if (route === "safety-confirmations") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const confirmations = await prisma().safetyConfirmation.findMany({
      distinct: ["userId"],
      orderBy: [{ userId: "asc" }, { createdAt: "desc" }],
    });
    return Response.json({ confirmations });
  }
  if (route === "aid-needs") {
    const user = await getCurrentUser(request);
    const needs = await prisma().aidNeed.findMany({
      where:
        user?.role === "AGENCY"
          ? undefined
          : { status: { in: ["OPEN", "APPROVED", "PARTIALLY_FULFILLED"] } },
      select: {
        id: true,
        item: true,
        description: true,
        quantity: true,
        allocated: true,
        fulfilled: true,
        unit: true,
        priority: true,
        status: true,
        district: true,
        latitude: true,
        longitude: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
    return Response.json({ needs });
  }
  if (route === "warehouse/items") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const items = await prisma().warehouseItem.findMany({
      orderBy: [{ name: "asc" }, { createdAt: "desc" }],
      take: 500,
      include: {
        movements: {
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { id: true, type: true, quantity: true, note: true, createdAt: true },
        },
      },
    });
    return Response.json({
      items: items.map((item) => ({
        ...item,
        availableQuantity: item.quantity - item.reservedQuantity,
      })),
    });
  }
  if (route === "aid-distributions") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const distributions = await prisma().aidDistribution.findMany({
      where:
        auth.user.role === "AGENCY"
          ? undefined
          : { recipientUserId: auth.user.id },
      orderBy: { createdAt: "desc" },
      include: {
        warehouseItem: {
          select: { id: true, name: true, unit: true },
        },
      },
    });
    return Response.json({ distributions });
  }
  if (route === "recovery-projects") {
    const projects = await prisma().recoveryProject.findMany({
      select: {
        id: true,
        title: true,
        description: true,
        type: true,
        status: true,
        progress: true,
        district: true,
        latitude: true,
        longitude: true,
        startsAt: true,
        targetAt: true,
        completedAt: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    });
    return Response.json({ projects });
  }
  if (route === "education") {
    const articles = await prisma().educationArticle.findMany({
      where: { published: true },
      select: {
        id: true,
        title: true,
        category: true,
        content: true,
        sourceUrl: true,
        publishedAt: true,
        createdAt: true,
        updatedAt: true,
        images: {
          select: { id: true },
          orderBy: { position: "asc" },
        },
      },
      orderBy: { publishedAt: "desc" },
    });
    return Response.json({
      articles: articles.map(({ images, ...article }) => ({
        ...article,
        images: images.map((image) => ({
          ...image,
          imageUrl: educationImageUrl(article.id, image.id),
        })),
        imageUrl: images[0]
          ? educationImageUrl(article.id, images[0].id)
          : null,
      })),
    });
  }
  if (route === "notifications") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const notifications = await prisma().notification.findMany({
      where: { userId: auth.user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return Response.json({ notifications });
  }
  if (route === "agency/summary") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const [reports, sites, occupiedPeople, citizens, alerts, needs, projects, magma] = await Promise.all([
      prisma().citizenReport.count({ where: { status: "SUBMITTED" } }),
      prisma().evacuationPoint.count({ where: { status: { not: "CLOSED" } } }),
      prisma().evacuationStay.aggregate({
        where: { checkedOutAt: null },
        _sum: { persons: true },
      }),
      prisma().user.count({ where: { role: "CITIZEN", isActive: true } }),
      prisma().alert.count({ where: { status: "ACTIVE" } }),
      prisma().aidNeed.count({ where: { status: { in: ["OPEN", "APPROVED", "PARTIALLY_FULFILLED"] } } }),
      prisma().recoveryProject.count({ where: { status: { in: ["PLANNED", "IN_PROGRESS", "BLOCKED"] } } }),
      prisma().magmaSyncState.findMany({ orderBy: { endpoint: "asc" } }),
    ]);
    return Response.json({
      reports,
      evacuationSites: sites,
      occupiedPeople: occupiedPeople._sum.persons ?? 0,
      registeredCitizens: citizens,
      activeAlerts: alerts,
      openAidNeeds: needs,
      activeRecoveryProjects: projects,
      magma,
    });
  }
  if (route === "agency/aid-coverage") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const coverage = await prisma().aidNeed.groupBy({
      by: ["district"],
      where: { status: { not: "REJECTED" } },
      _sum: { quantity: true, allocated: true, fulfilled: true },
      _count: { _all: true },
    });
    return Response.json({
      coverage: coverage.map((row) => ({
        district: row.district,
        needs: row._count._all,
        requested: row._sum.quantity ?? 0,
        allocated: row._sum.allocated ?? 0,
        fulfilled: row._sum.fulfilled ?? 0,
        remaining:
          (row._sum.quantity ?? 0) -
          (row._sum.fulfilled ?? 0) -
          (row._sum.allocated ?? 0),
      })),
    });
  }
  if (route === "citizen/summary") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const [alerts, stays, latestConfirmation, points] = await Promise.all([
      prisma().alert.findMany({ where: { status: "ACTIVE" }, orderBy: { activatedAt: "desc" }, take: 20 }),
      prisma().evacuationStay.findMany({ where: { userId: auth.user.id, checkedOutAt: null }, include: { point: true } }),
      prisma().safetyConfirmation.findFirst({ where: { userId: auth.user.id }, orderBy: { createdAt: "desc" } }),
      getPublicEvacuationPoints(),
    ]);
    return Response.json({
      alerts: alerts.map((alert) => ({
        id: alert.id,
        volcanoCode: alert.volcanoCode,
        sourceEndpoint: alert.sourceEndpoint,
        officialSourceUrl: alert.officialSourceUrl,
        officialRecommendation: alert.officialRecommendation,
        title: alert.title,
        body: alert.body,
        level: alert.level,
        status: alert.status,
        activatedAt: alert.activatedAt,
      })),
      evacuationStays: stays.map((stay) => ({
        id: stay.id,
        persons: stay.persons,
        checkedInAt: stay.checkedInAt,
        point: {
          id: stay.point.id,
          name: stay.point.name,
          address: stay.point.address,
          latitude: stay.point.latitude,
          longitude: stay.point.longitude,
          status: stay.point.status,
        },
      })),
      latestConfirmation,
      evacuationPoints: points,
    });
  }
  if (route === "push-subscriptions") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const subscriptions = await prisma().pushSubscription.findMany({
      where: { userId: auth.user.id },
      select: { id: true, platform: true, createdAt: true, updatedAt: true },
    });
    return Response.json({ subscriptions });
  }
  if (route === "push-subscriptions/config") {
    const config = getFirebaseWebConfig();
    if (!config) {
      return Response.json(
        { message: "Konfigurasi Firebase Web FCM belum lengkap." },
        { status: 503 },
      );
    }
    return Response.json(config);
  }

  const [resource, id, action] = path;
  if (resource === "education" && id && action === "image") {
    const imageId = path[3];
    const article = await prisma().educationArticle.findFirst({
      where: { id, published: true },
      select: {
        images: {
          where: imageId ? { id: imageId } : undefined,
          orderBy: { position: "asc" },
          take: 1,
          select: { contentType: true, data: true },
        },
      },
    });
    const image = article?.images[0];
    if (!image) return notFound();

    return new Response(new Uint8Array(image.data), {
      headers: {
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Content-Length": String(image.data.byteLength),
        "Content-Type": image.contentType,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (resource === "hazard-zones" && id) {
    const zone = await prisma().hazardZone.findUnique({ where: { id } });
    if (!zone) return notFound();
    const user = await getCurrentUser(request);
    if (
      user?.role !== "AGENCY" &&
      (zone.status !== "ACTIVE" ||
        (zone.sourceExpiresAt !== null && zone.sourceExpiresAt <= new Date()))
    ) {
      return notFound();
    }
    return Response.json({
      zone: {
        id: zone.id,
        name: zone.name,
        volcanoCode: zone.volcanoCode,
        geometryGeoJson: zone.geometryGeoJson,
        sourceAuthority: zone.sourceAuthority,
        sourceTitle: zone.sourceTitle,
        sourceUrl: zone.sourceUrl,
        sourceIssuedAt: zone.sourceIssuedAt,
        sourceExpiresAt: zone.sourceExpiresAt,
        status: zone.status,
        verifiedAt: zone.verifiedAt,
        createdAt: zone.createdAt,
        updatedAt: zone.updatedAt,
      },
    });
  }
  if (resource === "evacuation-points" && id) {
    const points = await getPublicEvacuationPoints();
    const point = points.find((item) => item.id === id);
    return point ? Response.json({ point }) : notFound();
  }
  if (
    resource === "reports" &&
    id &&
    action === "attachments" &&
    path[3]
  ) {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const attachment = await prisma().reportAttachment.findUnique({
      where: { id: path[3] },
      include: { report: { select: { authorId: true } } },
    });
    if (
      !attachment ||
      attachment.reportId !== id ||
      (auth.user.role !== "AGENCY" &&
        attachment.report.authorId !== auth.user.id)
    ) {
      return notFound();
    }
    return new Response(new Uint8Array(attachment.data), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="${attachment.id}.${attachment.contentType === "image/png" ? "png" : attachment.contentType === "image/webp" ? "webp" : "jpg"}"`,
        "Content-Length": String(attachment.data.byteLength),
        "Content-Type": attachment.contentType,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  if (resource === "reports" && id && !action) {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const report = await prisma().citizenReport.findUnique({
      where: { id },
      include: {
        attachments: {
          select: { id: true, contentType: true, createdAt: true },
        },
      },
    });
    if (!report || (auth.user.role !== "AGENCY" && report.authorId !== auth.user.id)) {
      return notFound();
    }
    return Response.json({ report });
  }
  if (resource === "alerts" && id) {
    const alert = await prisma().alert.findUnique({ where: { id } });
    const user = await getCurrentUser(request);
    if (
      !alert ||
      (alert.status !== "ACTIVE" && user?.role !== "AGENCY")
    ) {
      return notFound();
    }
    return Response.json({
      alert: {
        id: alert.id,
        volcanoCode: alert.volcanoCode,
        sourceEndpoint: alert.sourceEndpoint,
        officialSourceUrl: alert.officialSourceUrl,
        officialRecommendation: alert.officialRecommendation,
        title: alert.title,
        body: alert.body,
        level: alert.level,
        status: alert.status,
        activatedAt: alert.activatedAt,
        closedAt: alert.closedAt,
        createdAt: alert.createdAt,
        updatedAt: alert.updatedAt,
      },
    });
  }
  if (resource === "notifications" && id) {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const notification = await prisma().notification.findFirst({
      where: { id, userId: auth.user.id },
    });
    return notification ? Response.json({ notification }) : notFound();
  }
  if (resource === "aid-distributions" && id && action === "receipt") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const distribution = await prisma().aidDistribution.findUnique({
      where: { id },
      select: { id: true, status: true, recipientUserId: true },
    });
    if (
      !distribution ||
      (auth.user.role !== "AGENCY" && distribution.recipientUserId !== auth.user.id)
    ) {
      return notFound();
    }
    return Response.json({ distribution });
  }
  return notFound();
}

async function handlePost(request: Request, path: string[]): Promise<Response> {
  const route = path.join("/");

  if (route === "hazard-zones") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, zoneSchema);
    if ("response" in parsed) return parsed.response;
    if (!(await knownVolcanoCode(parsed.data.volcanoCode))) {
      return Response.json({ message: "Kode gunung tidak ditemukan dalam data MAGMA tersinkron." }, { status: 422 });
    }
    const zone = await prisma().hazardZone.create({
      data: { ...parsed.data, createdById: auth.user.id },
    });
    await audit(auth.user.id, "CREATE", "HazardZone", zone.id);
    return Response.json({ zone }, { status: 201 });
  }
  if (path[0] === "hazard-zones" && path[1] && path[2] === "verify") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const zone = await prisma().hazardZone.findUnique({ where: { id: path[1] } });
    if (!zone) return notFound();
    if (zone.status !== "DRAFT") return conflict("Hanya zona DRAFT yang dapat diverifikasi.");
    if (zone.sourceExpiresAt && zone.sourceExpiresAt <= new Date()) {
      return Response.json({ message: "Masa berlaku sumber zona telah lewat." }, { status: 422 });
    }
    const invalidReason = await validateGeometry(
      geometrySchema.parse(zone.geometryGeoJson),
    );
    if (invalidReason) {
      return Response.json({ message: "Geometri zona tidak valid.", reason: invalidReason }, { status: 422 });
    }
    const updated = await prisma().hazardZone.update({
      where: { id: zone.id },
      data: { status: "ACTIVE", verifiedById: auth.user.id, verifiedAt: new Date() },
    });
    await audit(auth.user.id, "VERIFY", "HazardZone", zone.id);
    return Response.json({ zone: updated });
  }
  if (route === "evacuation-points") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, evacuationPointSchema);
    if ("response" in parsed) return parsed.response;
    const point = await prisma().evacuationPoint.create({
      data: { ...parsed.data, createdById: auth.user.id },
    });
    await audit(auth.user.id, "CREATE", "EvacuationPoint", point.id);
    return Response.json({ point }, { status: 201 });
  }
  if (path[0] === "evacuation-points" && path[1] && path[2] === "check-in") {
    const auth = await authenticate(request, UserRole.CITIZEN);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z.object({ persons: z.number().int().min(1).max(20).default(1) }).strict(),
    );
    if ("response" in parsed) return parsed.response;
    const result = await prisma().$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${auth.user.id} FOR UPDATE`;
      await transaction.$queryRaw`SELECT "id" FROM "EvacuationPoint" WHERE "id" = ${path[1]} FOR UPDATE`;
      const point = await transaction.evacuationPoint.findUnique({
        where: { id: path[1] },
      });
      if (!point) return { error: "NOT_FOUND" as const };
      if (point.status !== "OPEN") return { error: "NOT_OPEN" as const };
      const existing = await transaction.evacuationStay.findFirst({
        where: { userId: auth.user.id, checkedOutAt: null },
      });
      if (existing) return { error: "ALREADY_CHECKED_IN" as const };
      const occupancy = await transaction.evacuationStay.aggregate({
        where: { pointId: point.id, checkedOutAt: null },
        _sum: { persons: true },
      });
      const current = occupancy._sum.persons ?? 0;
      if (current + parsed.data.persons > point.capacity) {
        return { error: "CAPACITY_EXCEEDED" as const };
      }
      const stay = await transaction.evacuationStay.create({
        data: { userId: auth.user.id, pointId: point.id, persons: parsed.data.persons },
      });
      return { stay };
    });
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return notFound();
      return conflict(
        result.error === "CAPACITY_EXCEEDED"
          ? "Kapasitas titik evakuasi tidak mencukupi."
          : result.error === "ALREADY_CHECKED_IN"
            ? "Warga sudah terdaftar di titik ini."
            : "Titik evakuasi tidak sedang menerima warga.",
      );
    }
    return Response.json({ stay: result.stay }, { status: 201 });
  }
  if (path[0] === "evacuation-points" && path[1] && path[2] === "check-out") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z.object({ userId: z.string().uuid().optional() }).strict(),
    );
    if ("response" in parsed) return parsed.response;
    if (auth.user.role === "AGENCY" && !parsed.data.userId) {
      return Response.json(
        { message: "userId wajib bagi instansi untuk memilih check-in." },
        { status: 422 },
      );
    }
    const stay = await prisma().evacuationStay.findFirst({
      where: {
        pointId: path[1],
        checkedOutAt: null,
        userId: auth.user.role === "AGENCY" ? parsed.data.userId : auth.user.id,
      },
      orderBy: { checkedInAt: "desc" },
    });
    if (!stay) return notFound();
    const updated = await prisma().evacuationStay.update({
      where: { id: stay.id },
      data: { checkedOutAt: new Date() },
    });
    return Response.json({ stay: updated });
  }
  if (route === "safety-confirmations") {
    const auth = await authenticate(request, UserRole.CITIZEN);
    if ("response" in auth) return auth.response;
    const bodySchema = z
      .object({
        status: z.enum(["SAFE", "NEEDS_ASSISTANCE"]),
        note: z.string().trim().max(500).optional(),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z.number().min(-180).max(180).optional(),
        locationConsent: z.boolean().default(false),
      })
      .strict()
      .superRefine((value, context) => {
        if ((value.latitude === undefined) !== (value.longitude === undefined)) {
          context.addIssue({
            code: "custom",
            message: "Latitude dan longitude harus diisi bersama.",
          });
        }
        if (
          (value.latitude !== undefined || value.longitude !== undefined) &&
          !value.locationConsent
        ) {
          context.addIssue({
            code: "custom",
            message: "locationConsent: true wajib saat mengirim koordinat.",
            path: ["locationConsent"],
          });
        }
      })
      .transform(({ locationConsent, ...data }) => {
        void locationConsent;
        return data;
      });
    const parsed = await parseJson(request, bodySchema);
    if ("response" in parsed) return parsed.response;
    const confirmation = await prisma().safetyConfirmation.create({
      data: { ...parsed.data, userId: auth.user.id },
    });
    return Response.json({ confirmation }, { status: 201 });
  }
  if (route === "reports") {
    const auth = await authenticate(request, UserRole.CITIZEN);
    if ("response" in auth) return auth.response;
    const isMultipart = request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("multipart/form-data");
    let reportData: z.infer<typeof reportSchema>;
    let attachments: Array<{
      contentType: string;
      data: Uint8Array<ArrayBuffer>;
    }> = [];
    if (isMultipart) {
      const parsed = await parseReportMultipart(request);
      if ("response" in parsed) return parsed.response;
      reportData = parsed.data;
      attachments = parsed.attachments;
    } else {
      const parsed = await parseJson(request, reportSchema);
      if ("response" in parsed) return parsed.response;
      reportData = parsed.data;
    }
    if (
      reportData.volcanoCode &&
      !(await knownVolcanoCode(reportData.volcanoCode))
    ) {
      return Response.json(
        { message: "Kode gunung tidak ditemukan dalam data MAGMA tersinkron." },
        { status: 422 },
      );
    }
    const report = await prisma().citizenReport.create({
      data: {
        ...reportData,
        author: { connect: { id: auth.user.id } },
        ...(attachments.length > 0
          ? {
              attachments: {
                create: attachments.map((attachment) => ({
                  ...attachment,
                  uploadedBy: { connect: { id: auth.user.id } },
                })),
              },
            }
          : {}),
      },
      include: {
        attachments: {
          select: { id: true, contentType: true, createdAt: true },
        },
      },
    });
    await audit(auth.user.id, "CREATE", "CitizenReport", report.id, {
      attachmentCount: attachments.length,
      urgency: report.urgency,
    });
    return Response.json({ report }, { status: 201 });
  }
  if (path[0] === "reports" && path[1] && path[2] === "aid-need") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z
        .object({
          item: z.string().trim().min(2).max(120),
          quantity: z.number().int().positive().max(1_000_000),
          unit: z.string().trim().min(1).max(40),
          priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
          district: z.string().trim().max(120).optional(),
        })
        .strict(),
    );
    if ("response" in parsed) return parsed.response;
    const result = await prisma().$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "CitizenReport" WHERE "id" = ${path[1]} FOR UPDATE`;
      const report = await transaction.citizenReport.findUnique({
        where: { id: path[1] },
        include: { aidNeed: { select: { id: true } } },
      });
      if (!report) return { error: "NOT_FOUND" as const };
      if (
        report.type !== "AID_REQUEST" ||
        !["VERIFIED", "IN_PROGRESS"].includes(report.status)
      ) {
        return { error: "REPORT_NOT_VERIFIED" as const };
      }
      if (report.aidNeed) return { error: "ALREADY_CONVERTED" as const };
      const need = await transaction.aidNeed.create({
        data: {
          ...parsed.data,
          description: report.description,
          latitude: report.latitude,
          longitude: report.longitude,
          reportId: report.id,
          createdById: auth.user.id,
        },
      });
      return { need };
    });
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return notFound();
      return conflict(
        result.error === "ALREADY_CONVERTED"
          ? "Laporan sudah dihubungkan dengan kebutuhan bantuan."
          : "Hanya laporan kebutuhan yang sudah diverifikasi dapat dikonversi.",
      );
    }
    await audit(auth.user.id, "CONVERT_TO_AID_NEED", "CitizenReport", path[1]);
    return Response.json({ need: result.need }, { status: 201 });
  }
  if (route === "alerts") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, alertSchema);
    if ("response" in parsed) return parsed.response;
    if (
      !(await verifyAlertSource(
        parsed.data.volcanoCode,
        parsed.data.sourceEndpoint,
        parsed.data.sourceHash,
      ))
    ) {
      return Response.json({ message: "Referensi sumber harus berasal dari snapshot atau histori MAGMA tersinkron." }, { status: 422 });
    }
    if (
      !(await containsOfficialRecommendation(
        parsed.data.sourceEndpoint,
        parsed.data.sourceHash,
        parsed.data.officialRecommendation,
        parsed.data.officialSourceUrl,
      ))
    ) {
      return Response.json(
        { message: "Rekomendasi harus dikutip dari payload MAGMA yang dipilih." },
        { status: 422 },
      );
    }
    try {
      const alert = await prisma().alert.create({
        data: { ...parsed.data, createdById: auth.user.id },
      });
      await audit(auth.user.id, "CREATE", "Alert", alert.id);
      return Response.json({ alert }, { status: 201 });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return conflict("Peringatan untuk versi sumber MAGMA ini sudah dibuat.");
      }
      throw error;
    }
  }
  if (path[0] === "alerts" && path[1] && path[2] === "activate") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    return activateAlert(path[1], auth.user);
  }
  if (route === "aid-needs") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, aidNeedSchema);
    if ("response" in parsed) return parsed.response;
    const need = await prisma().aidNeed.create({
      data: { ...parsed.data, createdById: auth.user.id },
    });
    await audit(auth.user.id, "CREATE", "AidNeed", need.id);
    return Response.json({ need }, { status: 201 });
  }
  if (route === "warehouse/items") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, warehouseItemSchema);
    if ("response" in parsed) return parsed.response;
    const item = await prisma().$transaction(async (transaction) => {
      const created = await transaction.warehouseItem.create({
        data: { ...parsed.data, createdById: auth.user.id },
      });
      if (parsed.data.quantity > 0) {
        await transaction.warehouseStockMovement.create({
          data: {
            itemId: created.id,
            createdById: auth.user.id,
            type: "INBOUND",
            quantity: parsed.data.quantity,
            note: "Stok awal",
          },
        });
      }
      return created;
    });
    await audit(auth.user.id, "CREATE", "WarehouseItem", item.id, {
      initialQuantity: item.quantity,
    });
    return Response.json({ item }, { status: 201 });
  }
  if (route === "aid-distributions") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z
        .object({
          needId: z.string().uuid(),
          quantity: z.number().int().positive(),
          warehouseItemId: z.string().uuid().optional(),
          recipient: z.string().trim().max(160).optional(),
          recipientUserId: z.string().uuid().optional(),
        })
        .strict(),
    );
    if ("response" in parsed) return parsed.response;
    if (parsed.data.recipientUserId) {
      const recipient = await prisma().user.findFirst({
        where: {
          id: parsed.data.recipientUserId,
          role: "CITIZEN",
          isActive: true,
        },
        select: { id: true },
      });
      if (!recipient) {
        return Response.json(
          { message: "Penerima harus merupakan akun warga aktif." },
          { status: 422 },
        );
      }
    }
    const result = await prisma().$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "AidNeed" WHERE "id" = ${parsed.data.needId} FOR UPDATE`;
      const need = await transaction.aidNeed.findUnique({
        where: { id: parsed.data.needId },
      });
      if (!need) return { error: "NOT_FOUND" as const };
      if (["FULFILLED", "REJECTED"].includes(need.status)) {
        return { error: "CLOSED" as const };
      }
      if (need.fulfilled + need.allocated + parsed.data.quantity > need.quantity) {
        return { error: "OVER_ALLOCATED" as const };
      }
      if (parsed.data.warehouseItemId) {
        await transaction.$queryRaw`SELECT "id" FROM "WarehouseItem" WHERE "id" = ${parsed.data.warehouseItemId} FOR UPDATE`;
        const warehouseItem = await transaction.warehouseItem.findUnique({
          where: { id: parsed.data.warehouseItemId },
        });
        if (!warehouseItem) return { error: "WAREHOUSE_ITEM_NOT_FOUND" as const };
        const reservation = validateWarehouseReservation({
          stock: warehouseItem.quantity,
          reserved: warehouseItem.reservedQuantity,
          requested: parsed.data.quantity,
          itemUnit: warehouseItem.unit,
          needUnit: need.unit,
        });
        if (!reservation.ok && reservation.reason === "UNIT_MISMATCH") {
          return { error: "WAREHOUSE_UNIT_MISMATCH" as const };
        }
        if (!reservation.ok && reservation.reason === "INSUFFICIENT_STOCK") {
          return { error: "INSUFFICIENT_WAREHOUSE_STOCK" as const };
        }
        if (!reservation.ok) return { error: "INVALID_WAREHOUSE_STOCK" as const };
        await transaction.warehouseItem.update({
          where: { id: warehouseItem.id },
          data: {
            reservedQuantity: {
              increment: parsed.data.quantity,
            },
          },
        });
        await transaction.warehouseStockMovement.create({
          data: {
            itemId: warehouseItem.id,
            createdById: auth.user.id,
            type: "RESERVED",
            quantity: parsed.data.quantity,
            note: "Reservasi penyaluran bantuan",
          },
        });
      }
      const distribution = await transaction.aidDistribution.create({
        data: { ...parsed.data, createdById: auth.user.id },
      });
      await transaction.aidNeed.update({
        where: { id: need.id },
        data: { allocated: { increment: parsed.data.quantity }, status: "APPROVED" },
      });
      return { distribution };
    });
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return notFound();
      if (result.error === "WAREHOUSE_ITEM_NOT_FOUND") return notFound();
      if (result.error === "WAREHOUSE_UNIT_MISMATCH") {
        return Response.json(
          { message: "Satuan barang gudang tidak sama dengan satuan kebutuhan." },
          { status: 422 },
        );
      }
      if (result.error === "INSUFFICIENT_WAREHOUSE_STOCK") {
        return conflict("Stok tersedia tidak cukup untuk mereservasi distribusi.");
      }
      if (result.error === "INVALID_WAREHOUSE_STOCK") {
        return conflict("Jumlah stok gudang saat ini tidak valid.");
      }
      return conflict(
        result.error === "OVER_ALLOCATED"
          ? "Jumlah distribusi melebihi kebutuhan yang belum dialokasikan."
          : "Kebutuhan sudah ditutup.",
      );
    }
    await audit(auth.user.id, "CREATE", "AidDistribution", result.distribution.id);
    return Response.json({ distribution: result.distribution }, { status: 201 });
  }
  if (route === "recovery-projects") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, recoverySchema);
    if ("response" in parsed) return parsed.response;
    const project = await prisma().recoveryProject.create({
      data: { ...parsed.data, createdById: auth.user.id },
    });
    await audit(auth.user.id, "CREATE", "RecoveryProject", project.id);
    return Response.json({ project }, { status: 201 });
  }
  if (route === "education") {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseEducationMultipart(request, educationSchema);
    if ("response" in parsed) return parsed.response;
    const article = await prisma().educationArticle.create({
      data: {
        ...parsed.data,
        createdById: auth.user.id,
        publishedAt: parsed.data.published ? new Date() : null,
        ...(parsed.images
          ? {
              images: {
                create: parsed.images.map(({ position, ...image }) => ({
                  ...image,
                  position,
                })),
              },
            }
          : {}),
      },
      include: {
        images: {
          select: { id: true, position: true },
          orderBy: { position: "asc" },
        },
      },
    });
    await audit(auth.user.id, "CREATE", "EducationArticle", article.id);
    return Response.json(
      {
        article: {
          ...article,
          images: article.images.map((image) => ({
            ...image,
            imageUrl: educationImageUrl(article.id, image.id),
          })),
          imageUrl: article.images[0]
            ? educationImageUrl(article.id, article.images[0].id)
            : null,
        },
      },
      { status: 201 },
    );
  }
  if (route === "push-subscriptions") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, pushSubscriptionSchema);
    if ("response" in parsed) return parsed.response;
    const subscription = await prisma().$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${auth.user.id} FOR UPDATE`;
      const current = await transaction.pushSubscription.findUnique({
        where: { token: parsed.data.token },
        select: { userId: true },
      });
      if (current && current.userId !== auth.user.id) {
        return "OWNED_BY_ANOTHER_USER" as const;
      }
      if (!current) {
        const count = await transaction.pushSubscription.count({
          where: { userId: auth.user.id },
        });
        if (count >= 10) return null;
      }
      return transaction.pushSubscription.upsert({
        where: { token: parsed.data.token },
        create: {
          userId: auth.user.id,
          token: parsed.data.token,
          platform: parsed.data.platform,
        },
        update: {
          userId: auth.user.id,
          platform: parsed.data.platform,
        },
        select: { id: true, platform: true, createdAt: true },
      });
    });
    if (subscription === "OWNED_BY_ANOTHER_USER") {
      return Response.json(
        { message: "Token FCM sudah terdaftar pada akun lain." },
        { status: 409 },
      );
    }
    if (!subscription) {
      return Response.json(
        { message: "Batas 10 perangkat push per akun telah tercapai." },
        { status: 409 },
      );
    }
    return Response.json({ subscription }, { status: 201 });
  }
  if (route === "profile/location") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, profileLocationSchema);
    if ("response" in parsed) return parsed.response;
    const user = await prisma().user.update({
      where: { id: auth.user.id },
      data: {
        ...(parsed.data.latitude !== undefined
          ? { latitude: parsed.data.latitude }
          : {}),
        ...(parsed.data.longitude !== undefined
          ? { longitude: parsed.data.longitude }
          : {}),
        ...(parsed.data.districtCode !== undefined
          ? { districtCode: parsed.data.districtCode }
          : {}),
      },
      select: { id: true, latitude: true, longitude: true, districtCode: true },
    });
    return Response.json({ user });
  }
  if (route === "ai/chat") {
    return handleAiChat(request);
  }
  return notFound();
}

async function handlePatch(request: Request, path: string[]): Promise<Response> {
  const [resource, id, action] = path;
  if (resource === "alerts" && id) {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z.object({ status: z.literal("CLOSED") }).strict(),
    );
    if ("response" in parsed) return parsed.response;
    const alert = await prisma().alert.updateMany({
      where: { id, status: "ACTIVE" },
      data: { status: "CLOSED", closedAt: new Date() },
    });
    if (alert.count !== 1) return notFound();
    await audit(auth.user.id, "CLOSE", "Alert", id);
    return Response.json({ id, status: "CLOSED" });
  }
  if (resource === "hazard-zones" && id && !action) {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z.object({ status: z.literal("RETIRED") }).strict(),
    );
    if ("response" in parsed) return parsed.response;
    const zone = await prisma().hazardZone.updateMany({
      where: { id, status: { not: "RETIRED" } },
      data: { status: "RETIRED" },
    });
    if (zone.count !== 1) return notFound();
    await audit(auth.user.id, "RETIRE", "HazardZone", id);
    return Response.json({ id, status: "RETIRED" });
  }
  if (resource === "evacuation-points" && id && !action) {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, evacuationPointSchema.partial().strict());
    if ("response" in parsed) return parsed.response;
    if (Object.keys(parsed.data).length === 0) {
      return Response.json({ message: "Tidak ada field untuk diperbarui." }, { status: 422 });
    }
    const result = await prisma().$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "EvacuationPoint" WHERE "id" = ${id} FOR UPDATE`;
      const current = await transaction.evacuationPoint.findUnique({
        where: { id },
      });
      if (!current) return { error: "NOT_FOUND" as const };
      if (
        parsed.data.capacity !== undefined &&
        parsed.data.capacity < current.capacity
      ) {
        const occupancy = await transaction.evacuationStay.aggregate({
          where: { pointId: id, checkedOutAt: null },
          _sum: { persons: true },
        });
        if (parsed.data.capacity < (occupancy._sum.persons ?? 0)) {
          return { error: "CAPACITY_BELOW_OCCUPANCY" as const };
        }
      }
      const point = await transaction.evacuationPoint.update({
        where: { id },
        data: parsed.data,
      });
      return { point };
    });
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return notFound();
      return conflict("Kapasitas baru tidak boleh di bawah okupansi aktif.");
    }
    const { point } = result;
    await audit(auth.user.id, "UPDATE", "EvacuationPoint", id);
    return Response.json({ point });
  }
  if (resource === "reports" && id) {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z
        .object({
          status: z.enum(["VERIFIED", "IN_PROGRESS", "RESOLVED", "REJECTED"]),
          resolutionNote: z.string().trim().max(5000).optional(),
        })
        .strict(),
    );
    if ("response" in parsed) return parsed.response;
    const report = await prisma().citizenReport.updateMany({
      where: { id, status: { notIn: ["RESOLVED", "REJECTED"] } },
      data: { ...parsed.data, verifiedById: auth.user.id },
    });
    if (report.count !== 1) return notFound();
    await audit(auth.user.id, "VERIFY_OR_UPDATE", "CitizenReport", id, {
      status: parsed.data.status,
    });
    return Response.json({ id, ...parsed.data, verifiedById: auth.user.id });
  }
  if (resource === "aid-needs" && id) {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z
        .object({
          priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
          status: z.enum(["OPEN", "APPROVED", "REJECTED"]).optional(),
          description: z.string().trim().max(3000).optional(),
        })
        .strict(),
    );
    if ("response" in parsed) return parsed.response;
    if (Object.keys(parsed.data).length === 0) {
      return Response.json({ message: "Tidak ada field untuk diperbarui." }, { status: 422 });
    }
    const need = await prisma().aidNeed.updateMany({
      where: { id, fulfilled: 0, allocated: 0 },
      data: parsed.data,
    });
    if (need.count !== 1) return conflict("Kebutuhan tidak ditemukan atau sudah memiliki distribusi.");
    await audit(auth.user.id, "UPDATE", "AidNeed", id);
    return Response.json({ id, ...parsed.data });
  }
  if (resource === "warehouse" && id === "items" && action) {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, warehouseMovementSchema);
    if ("response" in parsed) return parsed.response;
    const result = await prisma().$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT "id" FROM "WarehouseItem" WHERE "id" = ${action} FOR UPDATE`;
      const current = await transaction.warehouseItem.findUnique({
        where: { id: action },
      });
      if (!current) return { error: "NOT_FOUND" as const };
      if (
        parsed.data.type === "OUTBOUND" &&
        parsed.data.quantity > current.quantity - current.reservedQuantity
      ) {
        return { error: "INSUFFICIENT_STOCK" as const };
      }
      const calculation = calculateWarehouseStock(current.quantity, parsed.data);
      if (!calculation.ok) return { error: calculation.reason };
      const item = await transaction.warehouseItem.update({
        where: { id: current.id },
        data: { quantity: calculation.quantity },
      });
      await transaction.warehouseStockMovement.create({
        data: {
          itemId: current.id,
          createdById: auth.user.id,
          type: parsed.data.type,
          quantity: parsed.data.quantity,
          note: parsed.data.note,
        },
      });
      return { item };
    });
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return notFound();
      if (result.error === "INSUFFICIENT_STOCK") {
        return conflict("Jumlah stok keluar melebihi stok tersedia.");
      }
      if (result.error === "STOCK_LIMIT") {
        return conflict("Jumlah stok tidak boleh melebihi batas maksimum.");
      }
      return conflict("Kuantitas stok saat ini tidak valid.");
    }
    await audit(auth.user.id, "STOCK_MOVEMENT", "WarehouseItem", action, {
      type: parsed.data.type,
      quantity: parsed.data.quantity,
    });
    return Response.json({ item: result.item });
  }
  if (resource === "aid-distributions" && id && !action) {
    if (!id) return notFound();
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z
        .object({
          status: z.enum(["DISPATCHED", "DELIVERED", "RECEIVED", "CANCELLED"]),
          receiptNote: z.string().trim().max(1000).optional(),
        })
        .strict(),
    );
    if ("response" in parsed) return parsed.response;
    const result = await updateDistributionStatus(id, parsed.data.status, parsed.data.receiptNote);
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return notFound();
      return conflict(result.error);
    }
    await audit(auth.user.id, "UPDATE", "AidDistribution", id, {
      status: parsed.data.status,
    });
    return Response.json({ distribution: result.distribution });
  }
  if (resource === "aid-distributions" && id && action === "receipt") {
    if (!id) return notFound();
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z.object({ note: z.string().trim().max(1000).optional() }).strict(),
    );
    if ("response" in parsed) return parsed.response;
    const distribution = await prisma().aidDistribution.findUnique({ where: { id } });
    if (
      !distribution ||
      (auth.user.role !== "AGENCY" && distribution.recipientUserId !== auth.user.id)
    ) {
      return notFound();
    }
    if (distribution.status !== "DELIVERED") {
      return conflict("Penerimaan hanya dapat dikonfirmasi setelah distribusi berstatus DELIVERED.");
    }
    const result = await updateDistributionStatus(id, "RECEIVED", parsed.data.note);
    if ("error" in result) return conflict(result.error);
    return Response.json({ distribution: result.distribution });
  }
  if (resource === "recovery-projects" && id) {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(request, recoverySchema.partial().strict());
    if ("response" in parsed) return parsed.response;
    if (Object.keys(parsed.data).length === 0) {
      return Response.json({ message: "Tidak ada field untuk diperbarui." }, { status: 422 });
    }
    const nextData = {
      ...parsed.data,
      ...(parsed.data.progress === 100 ? { status: "COMPLETED" as const, completedAt: new Date() } : {}),
    };
    const project = await prisma().recoveryProject.updateMany({
      where: { id },
      data: nextData,
    });
    if (project.count !== 1) return notFound();
    await audit(auth.user.id, "UPDATE", "RecoveryProject", id);
    return Response.json({ id, ...nextData });
  }
  if (resource === "education" && id) {
    const auth = await authenticate(request, UserRole.AGENCY);
    if ("response" in auth) return auth.response;
    const parsed = await parseEducationMultipart(
      request,
      educationSchema.partial().strict(),
    );
    if ("response" in parsed) return parsed.response;
    if (Object.keys(parsed.data).length === 0 && !parsed.images) {
      return Response.json({ message: "Tidak ada field untuk diperbarui." }, { status: 422 });
    }
    const updated = await prisma().$transaction(async (transaction) => {
      const current = await transaction.educationArticle.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!current) return null;

      const updateData = {
        ...parsed.data,
        ...(parsed.data.published === true ? { publishedAt: new Date() } : {}),
        ...(parsed.data.published === false ? { publishedAt: null } : {}),
      };
      if (Object.keys(updateData).length > 0 || parsed.images) {
        await transaction.educationArticle.update({
          where: { id },
          data: {
            ...updateData,
            ...(parsed.images
              ? {
                  images: {
                    deleteMany: {},
                    create: parsed.images.map(({ position, ...image }) => ({
                      ...image,
                      position,
                    })),
                  },
                }
              : {}),
          },
        });
      }
      const images = await transaction.educationArticleImage.findMany({
        where: { articleId: id },
        select: { id: true, position: true },
        orderBy: { position: "asc" },
      });
      return images;
    });
    if (updated === null) return notFound();
    await audit(auth.user.id, "UPDATE", "EducationArticle", id);
    return Response.json({
      id,
      ...parsed.data,
      images: updated.map((image) => ({
        ...image,
        imageUrl: educationImageUrl(id, image.id),
      })),
      imageUrl: updated[0] ? educationImageUrl(id, updated[0].id) : null,
    });
  }
  if (resource === "notifications" && id) {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const notification = await prisma().notification.updateMany({
      where: { id, userId: auth.user.id },
      data: { status: "READ", readAt: new Date() },
    });
    if (notification.count !== 1) return notFound();
    return Response.json({ id, status: "READ" });
  }
  return notFound();
}

type DistributionStatusResult =
  | { error: string }
  | { distribution: AidDistribution };

async function updateDistributionStatus(
  id: string,
  status: "DISPATCHED" | "DELIVERED" | "RECEIVED" | "CANCELLED",
  receiptNote?: string,
): Promise<DistributionStatusResult> {
  return prisma().$transaction(async (transaction) => {
    const existing = await transaction.aidDistribution.findUnique({ where: { id } });
    if (!existing) return { error: "NOT_FOUND" as const };
    await transaction.$queryRaw`SELECT "id" FROM "AidNeed" WHERE "id" = ${existing.needId} FOR UPDATE`;
    const current = await transaction.aidDistribution.findUnique({ where: { id } });
    if (!current) return { error: "NOT_FOUND" as const };
    const need = await transaction.aidNeed.findUnique({ where: { id: existing.needId } });
    if (!need) return { error: "Kebutuhan terkait tidak ditemukan." as const };
    const transitions: Record<string, string[]> = {
      PREPARING: ["DISPATCHED", "CANCELLED"],
      DISPATCHED: ["DELIVERED", "CANCELLED"],
      DELIVERED: ["RECEIVED", "CANCELLED"],
    };
    if (!(transitions[current.status] ?? []).includes(status)) {
      return { error: "Transisi status distribusi tidak diizinkan." as const };
    }
    if (
      current.warehouseItemId &&
      status === "CANCELLED" &&
      current.status !== "PREPARING"
    ) {
      return {
        error: "Distribusi terkait stok hanya dapat dibatalkan sebelum dikirim." as const,
      };
    }

    if (current.warehouseItemId && status === "DISPATCHED") {
      await transaction.$queryRaw`SELECT "id" FROM "WarehouseItem" WHERE "id" = ${current.warehouseItemId} FOR UPDATE`;
      const item = await transaction.warehouseItem.findUnique({
        where: { id: current.warehouseItemId },
      });
      if (!item || item.reservedQuantity < current.quantity || item.quantity < current.quantity) {
        return { error: "Reservasi stok untuk distribusi tidak valid." as const };
      }
      await transaction.warehouseItem.update({
        where: { id: item.id },
        data: {
          quantity: { decrement: current.quantity },
          reservedQuantity: { decrement: current.quantity },
        },
      });
      await transaction.warehouseStockMovement.create({
        data: {
          itemId: item.id,
          createdById: current.createdById,
          type: "OUTBOUND",
          quantity: current.quantity,
          note: `Dikirim untuk distribusi ${current.id}`,
        },
      });
    }
    if (current.warehouseItemId && status === "CANCELLED") {
      await transaction.$queryRaw`SELECT "id" FROM "WarehouseItem" WHERE "id" = ${current.warehouseItemId} FOR UPDATE`;
      const item = await transaction.warehouseItem.findUnique({
        where: { id: current.warehouseItemId },
      });
      if (!item || item.reservedQuantity < current.quantity) {
        return { error: "Reservasi stok untuk distribusi tidak valid." as const };
      }
      await transaction.warehouseItem.update({
        where: { id: item.id },
        data: { reservedQuantity: { decrement: current.quantity } },
      });
      await transaction.warehouseStockMovement.create({
        data: {
          itemId: item.id,
          createdById: current.createdById,
          type: "RELEASED",
          quantity: current.quantity,
          note: `Reservasi distribusi ${current.id} dibatalkan`,
        },
      });
    }

    const changes: Prisma.AidNeedUpdateInput = {};
    if (status === "RECEIVED") {
      changes.allocated = { decrement: current.quantity };
      changes.fulfilled = { increment: current.quantity };
    } else if (status === "CANCELLED") {
      changes.allocated = { decrement: current.quantity };
    }
    if (status === "RECEIVED" || status === "CANCELLED") {
      const fulfilled =
        need.fulfilled + (status === "RECEIVED" ? current.quantity : 0);
      changes.status =
        fulfilled >= need.quantity
          ? "FULFILLED"
          : fulfilled > 0
            ? "PARTIALLY_FULFILLED"
            : "APPROVED";
    }
    if (Object.keys(changes).length > 0) {
      await transaction.aidNeed.update({
        where: { id: need.id },
        data: changes,
      });
    }
    const distribution = await transaction.aidDistribution.update({
      where: { id },
      data: {
        status,
        ...(status === "DISPATCHED" ? { dispatchedAt: new Date() } : {}),
        ...(status === "RECEIVED"
          ? { receivedAt: new Date(), receiptNote: receiptNote ?? null }
          : {}),
        ...(receiptNote && status !== "RECEIVED" ? { receiptNote } : {}),
      },
    });
    return { distribution };
  });
}

async function handleDelete(request: Request, path: string[]): Promise<Response> {
  if (path[0] === "push-subscriptions") {
    const auth = await authenticate(request);
    if ("response" in auth) return auth.response;
    const parsed = await parseJson(
      request,
      z.object({ token: z.string().min(20).max(4096) }).strict(),
    );
    if ("response" in parsed) return parsed.response;
    await prisma().pushSubscription.deleteMany({
      where: { userId: auth.user.id, token: parsed.data.token },
    });
    return Response.json({ message: "Token FCM dihapus." });
  }
  return notFound();
}

export async function handleKentongApi(
  request: Request,
  path: string[],
): Promise<Response> {
  if (request.method !== "GET" && !isSameOriginRequest(request)) {
    return Response.json({ message: "Origin tidak diizinkan." }, { status: 403 });
  }
  if (request.method === "GET") return handleGet(request, path);
  if (request.method === "POST") return handlePost(request, path);
  if (request.method === "PATCH") return handlePatch(request, path);
  if (request.method === "DELETE") return handleDelete(request, path);
  return Response.json({ message: "Method tidak didukung." }, { status: 405 });
}

async function handleAiChat(request: Request): Promise<Response> {
  const auth = await authenticate(request);
  if ("response" in auth) return auth.response;
  const parsed = await parseJson(
    request,
    z
      .object({
        question: z.string().trim().min(5).max(2000),
        externalProcessingConsent: z.literal(true),
      })
      .strict(),
  );
  if ("response" in parsed) return parsed.response;
  return answerDisasterQuestion(parsed.data.question);
}
