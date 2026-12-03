import React from "react";

export interface BrandLogoProps {
  className?: string;
  size?: number | string;
  showText?: boolean;
  versionBadge?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = "",
  size = 36,
  showText = false,
  versionBadge = false,
}) => {
  const resolvedSize = typeof size === "number" ? `${size}px` : size === "md" ? "36px" : size === "sm" ? "24px" : size === "lg" ? "48px" : size;

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      <img
        src="/LogoVickyLive_01.png"
        alt="VP.ai Logo"
        style={{ width: resolvedSize, height: resolvedSize }}
        className="rounded-lg object-contain transition-transform hover:scale-105 shrink-0"
      />

      {showText && (
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-1.5 leading-none">
            <span className="font-display font-extrabold text-sm tracking-tight text-neutral-900">
              VP.ai
            </span>
            {versionBadge && (
              <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-800 border border-neutral-200 uppercase">
                v2.0.1
              </span>
            )}
          </div>
          <span className="text-[9px] font-mono text-neutral-500 tracking-wider uppercase mt-1">
            Fashion AI Studio
          </span>
        </div>
      )}
    </div>
  );
};

export default BrandLogo;
