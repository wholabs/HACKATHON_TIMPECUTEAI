export function KentongMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      height={size}
      viewBox="0 0 40 40"
      width={size}
    >
      <path d="M20 5 34 31H6L20 5Z" fill="#F5B800" />
      <path d="M20 11 28.8 27H11.2L20 11Z" fill="#172033" />
      <path d="M20 16 23.8 23H16.2L20 16Z" fill="#FFFFFF" />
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
