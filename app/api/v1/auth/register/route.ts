import { Prisma } from "@prisma/client";
import { z } from "zod";
import { isSameOriginRequest, parseJson } from "@/lib/api-utils";
import {
  createSession,
  hashPassword,
  matchesSecret,
  sessionCookie,
} from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
    password: z.string().min(12).max(72),
    role: z.enum(["CITIZEN", "AGENCY"]).default("CITIZEN"),
    agencyInviteCode: z.string().optional(),
    phone: z.string().trim().max(30).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    districtCode: z.string().trim().max(30).optional(),
    locationConsent: z.boolean().default(false),
  })
  .strict()
  .superRefine((value, context) => {
    if ((value.latitude === undefined) !== (value.longitude === undefined)) {
      context.addIssue({
        code: "custom",
        message: "Latitude dan longitude harus diisi bersama.",
        path: ["latitude"],
      });
    }
    if (
      (value.latitude !== undefined || value.longitude !== undefined) &&
      !value.locationConsent
    ) {
      context.addIssue({
        code: "custom",
        message: "Persetujuan lokasi wajib saat menyimpan koordinat.",
        path: ["locationConsent"],
      });
    }
  });

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return Response.json({ message: "Origin tidak diizinkan." }, { status: 403 });
  }

  const parsed = await parseJson(request, registerSchema);
  if ("response" in parsed) return parsed.response;

  const input = parsed.data;
  if (input.role === "AGENCY") {
    const inviteCode = process.env.AGENCY_INVITE_CODE;
    if (!inviteCode) {
      return Response.json(
        { message: "Pendaftaran instansi belum dibuka." },
        { status: 503 },
      );
    }
    if (
      !input.agencyInviteCode ||
      !matchesSecret(input.agencyInviteCode, inviteCode)
    ) {
      return Response.json({ message: "Kode undangan tidak valid." }, { status: 403 });
    }
  }

  const normalizedEmail = input.email.toLowerCase();
  try {
    const user = await getPrisma().user.create({
      data: {
        email: normalizedEmail,
        name: input.name,
        passwordHash: await hashPassword(input.password),
        role: input.role,
        phone: input.phone,
        latitude: input.latitude,
        longitude: input.longitude,
        districtCode: input.districtCode,
      },
      select: { id: true, email: true, name: true, role: true },
    });
    const session = await createSession(user.id);
    return Response.json(
      { user },
      {
        status: 201,
        headers: { "Set-Cookie": sessionCookie(session.token, session.expiresAt) },
      },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return Response.json(
        { message: "Alamat email sudah terdaftar." },
        { status: 409 },
      );
    }
    throw error;
  }
}
