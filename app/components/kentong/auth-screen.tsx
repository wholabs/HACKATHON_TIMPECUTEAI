"use client";

import { FormEvent, useState } from "react";
import { KentongWordmark } from "./brand";
import { Icon } from "./icons";
import { MobileShell } from "./mobile-shell";

type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: "CITIZEN" | "AGENCY";
};

type AuthMode = "login" | "register";

type AuthResponse = {
  user?: AuthUser;
  message?: string;
  issues?: Array<{
    path: Array<string | number>;
    message: string;
  }>;
};

const authFieldLabels: Record<string, string> = {
  name: "Nama lengkap",
  email: "Email",
  password: "Kata sandi",
  role: "Jenis akun",
  districtCode: "Wilayah/kode kecamatan",
  agencyInviteCode: "Kode undangan instansi",
  latitude: "Latitude",
  longitude: "Longitude",
  locationConsent: "Persetujuan lokasi",
};

export function AuthScreen({
  initialMode = "login",
  onBack,
  onSubmit,
}: {
  initialMode?: AuthMode;
  onBack: () => void;
  onSubmit: (user: AuthUser) => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [registerRole, setRegisterRole] = useState<"CITIZEN" | "AGENCY">("CITIZEN");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();
    const agencyInviteCode = String(form.get("agencyInviteCode") ?? "").trim();
    const districtCode = String(form.get("districtCode") ?? "").trim();

    setSubmitting(true);
    setError(undefined);

    try {
      const payload =
        mode === "login"
          ? { email, password }
          : {
              name,
              email,
              password,
              role: registerRole,
              districtCode: districtCode || undefined,
              ...(registerRole === "AGENCY" ? { agencyInviteCode } : {}),
            };
      const response = await fetch(
        mode === "login"
          ? "/api/v1/auth/login"
          : "/api/v1/auth/register",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const rawBody = await response.text();
      let body: AuthResponse = {};

      if (rawBody) {
        try {
          body = JSON.parse(rawBody) as AuthResponse;
        } catch {
          throw new Error("Server mengembalikan respons yang tidak valid.");
        }
      }

      if (!response.ok || !body.user) {
        const validationDetails = body.issues
          ?.map((issue) => {
            const field = issue.path
              .map((part) =>
                typeof part === "string"
                  ? authFieldLabels[part] ?? part
                  : String(part + 1),
              )
              .join(" → ");
            return `${field || "Data"}: ${issue.message}`;
          })
          .join(" ");
        throw new Error(
          validationDetails
            ? `${body.message ?? "Validasi gagal."} ${validationDetails}`
            : body.message ??
                (response.status >= 500
                  ? "Layanan autentikasi sedang tidak tersedia."
                  : "Autentikasi gagal."),
        );
      }

      const sessionResponse = await fetch("/api/v1/auth/me");
      if (!sessionResponse.ok) {
        throw new Error("Sesi berhasil dibuat tetapi belum dapat diverifikasi.");
      }

      const sessionBody = (await sessionResponse.json()) as {
        user?: AuthUser;
      };
      if (!sessionBody.user) {
        throw new Error("Sesi berhasil dibuat tetapi belum dapat diverifikasi.");
      }

      onSubmit(sessionBody.user);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Terjadi kesalahan jaringan.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <MobileShell className="bg-[#F8FAFC] px-4 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-10">
      <header className="flex items-center justify-between lg:max-w-[1184px] lg:self-center lg:w-full">
        <button
          aria-label="Kembali"
          className="flex size-10 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#172033]"
          onClick={onBack}
          type="button"
        >
          <Icon name="arrow-left" size={20} />
        </button>
        <KentongWordmark compact />
        <span className="size-10" />
      </header>

      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_520px] lg:items-center lg:gap-20 lg:self-center lg:w-full lg:max-w-[1184px]">
        <section className="mt-6 lg:mt-0">
          <p className="hidden text-[12px] font-bold uppercase tracking-[0.18em] text-[#F5B800] lg:block">
            Akses warga
          </p>
          <h1 className="text-[24px] font-bold tracking-[-0.3px] text-[#172033] sm:text-[30px] lg:text-[42px] lg:leading-[1.15]">
            {mode === "login" ? "Selamat Datang Kembali" : "Buat Akun Warga"}
          </h1>
          <p className="mt-1 max-w-xl text-[14px] leading-5 text-[#627188] sm:text-[16px] sm:leading-6">
            {mode === "login"
              ? "Masuk untuk memantau peringatan dini gunung api dan status evakuasi di wilayah Anda."
              : "Daftar untuk menerima peringatan dini dan melaporkan kondisi di wilayah Anda."}
          </p>
          <div className="mt-8 hidden max-w-lg grid-cols-3 gap-3 lg:grid">
            {["Peringatan dini", "Peta evakuasi", "Laporan warga"].map((item) => (
              <div
                className="rounded-[16px] border border-[#E5E7EB] bg-white px-4 py-4 text-[13px] font-semibold text-[#172033]"
                key={item}
              >
                {item}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-6 rounded-[20px] border border-[#E5E7EB] bg-white p-[21px] shadow-[0_1px_1px_rgba(23,32,51,0.04)] sm:p-8 lg:mt-0">
          <div className="grid grid-cols-2 rounded-[12px] bg-[#F1F5F9] p-1">
            <button
              className={`h-[34px] rounded-[8px] text-[14px] font-semibold ${
                mode === "login"
                  ? "bg-[#F5B800] text-[#172033]"
                  : "text-[#627188]"
              }`}
              onClick={() => {
                setMode("login");
                setError(undefined);
              }}
              type="button"
            >
              Masuk
            </button>
            <button
              className={`h-[34px] rounded-[8px] text-[14px] font-semibold ${
                mode === "register"
                  ? "bg-[#F5B800] text-[#172033]"
                  : "text-[#627188]"
              }`}
              onClick={() => {
                setMode("register");
                setError(undefined);
              }}
              type="button"
            >
              Daftar
            </button>
          </div>

          <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
            {mode === "register" && (
              <>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-semibold tracking-[0.1px] text-[#172033]">
                    Nama Lengkap
                  </span>
                  <span className="relative block">
                    <Icon
                      className="absolute left-[14px] top-[13px] text-[#627188]"
                      name="person"
                      size={20}
                    />
                    <input
                      autoComplete="name"
                      className="h-[46px] w-full rounded-[12px] border border-[#E5E7EB] bg-white pl-[41px] pr-4 text-[14px] text-[#1F2937] outline-none focus:border-[#F5B800]"
                      name="name"
                      maxLength={100}
                      minLength={2}
                      placeholder="Nama sesuai identitas"
                      required
                      type="text"
                    />
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-semibold tracking-[0.1px] text-[#172033]">
                    Wilayah/Kode Kecamatan
                  </span>
                  <input
                    className="h-[46px] w-full rounded-[12px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#1F2937] outline-none focus:border-[#F5B800]"
                    name="districtCode"
                    maxLength={30}
                    placeholder="Contoh: SLEMAN"
                    type="text"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["CITIZEN", "AGENCY"] as const).map((role) => (
                    <button
                      className={`h-[42px] rounded-[10px] border text-[12px] font-semibold ${
                        registerRole === role
                          ? "border-[#F5B800] bg-[#FFF9E8] text-[#172033]"
                          : "border-[#E5E7EB] bg-white text-[#627188]"
                      }`}
                      key={role}
                      onClick={() => setRegisterRole(role)}
                      type="button"
                    >
                      {role === "CITIZEN" ? "Warga" : "Instansi"}
                    </button>
                  ))}
                </div>
                {registerRole === "AGENCY" && (
                  <label className="block">
                    <span className="mb-1.5 block text-[12px] font-semibold tracking-[0.1px] text-[#172033]">
                      Kode Undangan Instansi
                    </span>
                    <input
                      className="h-[46px] w-full rounded-[12px] border border-[#E5E7EB] bg-white px-4 text-[14px] text-[#1F2937] outline-none focus:border-[#F5B800]"
                      name="agencyInviteCode"
                      required
                      type="password"
                    />
                  </label>
                )}
              </>
            )}

            <label className="block">
              <span className="mb-1.5 block text-[12px] font-semibold tracking-[0.1px] text-[#172033]">
                Email
              </span>
              <span className="relative block">
                <Icon
                  className="absolute left-[14px] top-[13px] text-[#627188]"
                  name="mail"
                  size={20}
                />
                <input
                  autoComplete="username"
                  className="h-[46px] w-full rounded-[12px] border border-[#E5E7EB] bg-white pl-[41px] pr-4 text-[14px] text-[#1F2937] outline-none focus:border-[#F5B800]"
                  name="email"
                  maxLength={254}
                  placeholder="nama@email.com"
                  required
                  type="email"
                />
              </span>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[12px] font-semibold tracking-[0.1px] text-[#172033]">
                Kata Sandi
              </span>
              <span className="relative block">
                <Icon
                  className="absolute left-[14px] top-[13px] text-[#627188]"
                  name="lock"
                  size={20}
                />
                <input
                  autoComplete="current-password"
                  className="h-[46px] w-full rounded-[12px] border border-[#E5E7EB] bg-white pl-[41px] pr-11 text-[14px] text-[#1F2937] outline-none focus:border-[#F5B800]"
                  name="password"
                  maxLength={72}
                  minLength={mode === "register" ? 12 : undefined}
                  required
                  type={showPassword ? "text" : "password"}
                />
                <button
                  aria-label={
                    showPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  className="absolute right-3 top-[13px] text-[#627188]"
                  onClick={() => setShowPassword((visible) => !visible)}
                  type="button"
                >
                  <Icon name={showPassword ? "eye-off" : "eye"} size={20} />
                </button>
              </span>
              {mode === "register" && (
                <span className="mt-1 block text-[11px] leading-4 text-[#627188]">
                  Gunakan 12–72 karakter.
                </span>
              )}
            </label>


            {error && (
              <p
                className="rounded-[12px] bg-[#FEE2E2] px-3 py-2 text-[12px] leading-5 text-[#DC2626]"
                role="alert"
              >
                {error}
              </p>
            )}

            <button
              className="mt-1 h-[48px] w-full rounded-2xl bg-[#F5B800] text-[14px] font-semibold text-[#172033] shadow-sm disabled:cursor-wait disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting
                ? "Memproses..."
                : mode === "login"
                  ? "Masuk ke KENTONG"
                  : registerRole === "AGENCY"
                    ? "Daftar Akun Instansi"
                    : "Daftar Akun Warga"}
            </button>
          </form>
        </section>
      </div>

      <footer className="mt-auto flex flex-col items-center gap-2 pb-2 pt-8 text-center lg:mt-4">
        <p className="text-[12px] text-[#627188]">
          Petugas BPBD, PVMBG, atau relawan resmi?
        </p>
        <button
          className="flex h-8 items-center gap-1.5 rounded-full bg-[#172033] px-4 text-[12px] font-semibold text-white"
          onClick={() => {
            setMode("register");
            setRegisterRole("AGENCY");
            setError(undefined);
          }}
          type="button"
        >
          <Icon name="shield" size={16} />
          Masuk Portal Instansi
        </button>
      </footer>
    </MobileShell>
  );
}
