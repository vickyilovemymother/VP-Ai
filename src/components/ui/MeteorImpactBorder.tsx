import React, { CSSProperties } from "react";
import { cn } from "../../lib/utils";

export interface MeteorImpactBorderProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  borderWidth?: number;
  borderRadius?: string;
  meteorColor?: string;
  glowColor?: string;
  innerBg?: string;
}

export const MeteorImpactBorder: React.FC<MeteorImpactBorderProps> = ({
  children,
  className,
  duration = 6,
  borderWidth = 1.5,
  borderRadius = "1.5rem",
  meteorColor = "rgba(34, 211, 238, 0.8)",
  glowColor = "rgba(34, 211, 238, 0.25)",
  innerBg = "bg-neutral-900",
}) => {
  return (
    <div
      className={cn("relative p-[1.5px] overflow-hidden group", className)}
      style={
        {
          borderRadius,
          "--duration": `${duration}s`,
          "--border-width": `${borderWidth}px`,
          "--meteor-color": meteorColor,
          "--glow-color": glowColor,
        } as CSSProperties
      }
    >
      {/* Animated rotating conical beam simulation */}
      <div
        className="absolute -inset-[100%] animate-[spin_var(--duration)_linear_infinite] opacity-60 group-hover:opacity-100 transition-opacity pointer-events-none"
        style={{
          background: `conic-gradient(from 0deg, transparent 0deg, transparent 270deg, ${meteorColor} 340deg, #ffffff 360deg)`,
        }}
      />

      {/* Subtle impact corner glow */}
      <div
        className="absolute inset-0 opacity-40 group-hover:opacity-80 transition-opacity pointer-events-none rounded-[inherit]"
        style={{
          boxShadow: `inset 0 0 12px ${glowColor}`,
        }}
      />

      {/* Internal Content Container */}
      <div
        className={cn("relative z-10 w-full h-full rounded-[inherit] overflow-hidden", innerBg)}
        style={{ borderRadius: `calc(${borderRadius} - 1.5px)` }}
      >
        {children}
      </div>
    </div>
  );
};

export default MeteorImpactBorder;
