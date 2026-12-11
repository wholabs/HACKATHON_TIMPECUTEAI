export function KentongMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      height={size}
      viewBox="0 0 48 40"
      width={size}
    >
      <path
        d="M4.5 34 17 11l6 10 6-14 14.5 27H4.5Z"
        fill="none"
        stroke="#F5B800"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3"
      />
      <path
        d="m12 34 7.5-13 5 8 5-10 8.5 15"
        fill="none"
        stroke="#FFC928"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.6"
      />
    </svg>
  );
}

export function KentongWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <KentongMark size={compact ? 24 : 40} />
      <div>
        <p className="text-[17px] font-extrabold tracking-[-0.4px] text-[#172033]">
          KENTONG
        </p>
        {!compact && (
          <p className="text-[10px] font-semibold tracking-[0.2px] text-[#627188]">
            Siap • Tanggap • Pulih
          </p>
        )}
      </div>
    </div>
  );
}
