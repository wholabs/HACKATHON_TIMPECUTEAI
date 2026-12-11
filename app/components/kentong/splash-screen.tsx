"use client";

import { useState } from "react";
import Image from "next/image";
import { Icon } from "./icons";
import { KentongWordmark } from "./brand";
import { MobileShell } from "./mobile-shell";

export function SplashScreen({
  onContinue,
}: {
  onContinue: (mode?: "login" | "register") => void;
}) {
  const [showAbout, setShowAbout] = useState(false);
  return (
    <MobileShell className="bg-white lg:grid lg:grid-cols-[0.82fr_1.18fr]">
      <section className="flex h-[214px] flex-col items-center justify-end bg-white px-6 pb-6 pt-14 sm:h-[230px] lg:h-full lg:items-stretch lg:justify-between lg:px-12 lg:py-12">
        <div className="flex flex-1 flex-col items-center justify-center lg:-translate-y-5">
          <KentongWordmark />
          <p className="mt-5 hidden max-w-md text-center text-[16px] leading-7 text-[#627188] lg:block">
            Sistem kesiapsiagaan dan pemantauan bencana untuk warga, relawan, dan
            instansi.
          </p>
        </div>

        <div className="hidden flex-col gap-3 lg:flex">
          <button
            className="h-[52px] rounded-2xl bg-[#F5B800] text-[16px] font-semibold text-[#172033] shadow-sm transition hover:bg-[#E8AD00] active:scale-[0.99]"
            onClick={() => onContinue("login")}
            type="button"
          >
            Masuk
          </button>
          <button
            className="h-[54px] rounded-2xl border border-[#E5E7EB] bg-white text-[16px] font-medium text-[#172033] transition hover:bg-[#F8FAFC] active:bg-[#F1F5F9]"
            onClick={() => onContinue("register")}
            type="button"
          >
            Daftar Akun Warga
          </button>
          <button
            className="flex h-8 items-center justify-center gap-1 text-[12px] font-semibold text-[#627188]"
            onClick={() => setShowAbout(true)}
            type="button"
          >
            Tentang KENTONG
            <Icon name="chevron-right" size={16} />
          </button>
        </div>
      </section>

      <section className="relative h-[472px] overflow-hidden sm:h-[520px] lg:h-full lg:min-h-[760px]">
        <Image
          alt="Pemandangan Gunung Merapi di Indonesia"
          className="object-cover"
          fill
          priority
          sizes="(min-width: 1024px) 60vw, 390px"
          src="/kentong/merapi-hires.png"
        />
        <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white to-transparent" />
        <svg
          aria-hidden="true"
          className="absolute inset-x-0 bottom-[-1px] h-[60px] w-full"
          preserveAspectRatio="none"
          viewBox="0 0 390 60"
        >
          <path d="M0 24C88 58 202 53 390 9V60H0V24Z" fill="#F5B800" />
          <path d="M0 34C97 62 217 57 390 18V60H0V34Z" fill="#FFFFFF" />
        </svg>
      </section>

      <section className="flex flex-1 flex-col gap-3 bg-white px-6 pb-8 pt-3 sm:px-10 lg:hidden">
        <button
          className="h-[52px] rounded-2xl bg-[#F5B800] text-[16px] font-semibold text-[#172033] shadow-sm transition active:scale-[0.99]"
          onClick={() => onContinue("login")}
          type="button"
        >
          Masuk
        </button>
        <button
          className="h-[54px] rounded-2xl border border-[#E5E7EB] bg-white text-[16px] font-medium text-[#172033] transition active:bg-[#F8FAFC]"
          onClick={() => onContinue("register")}
          type="button"
        >
          Daftar Akun Warga
        </button>
        <button
          className="flex h-8 items-center justify-center gap-1 text-[12px] font-semibold text-[#627188]"
          onClick={() => setShowAbout(true)}
          type="button"
        >
          Tentang KENTONG
          <Icon name="chevron-right" size={16} />
        </button>
      </section>
      {showAbout && (
        <div
          aria-modal="true"
          className="absolute inset-0 z-50 flex items-end bg-[#172033]/40 p-4 sm:items-center sm:justify-center"
          role="dialog"
        >
          <section className="w-full max-w-md rounded-[24px] bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#F5B800]">
                  Tentang
                </p>
                <h2 className="mt-1 text-[20px] font-bold text-[#172033]">
                  KENTONG
                </h2>
              </div>
              <button
                aria-label="Tutup"
                className="h-9 rounded-full bg-[#F1F5F9] px-3 text-[12px] font-semibold text-[#172033]"
                onClick={() => setShowAbout(false)}
                type="button"
              >
                Tutup
              </button>
            </div>
            <p className="mt-3 text-[13px] leading-6 text-[#627188]">
              Platform kesiapsiagaan dan pemantauan bencana untuk warga,
              relawan, dan instansi. KENTONG menghubungkan peringatan,
              evakuasi, laporan, bantuan, dan pemulihan dengan sumber
              informasi internal dan resmi.
            </p>
          </section>
        </div>
      )}
    </MobileShell>
  );
}
