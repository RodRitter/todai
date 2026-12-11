import { useId } from "react";
import wordmark from "@/assets/todai-wordmark.png";
import { cn } from "@/lib/utils";

export function BrandLogo({ variant = "wordmark", size = "default", className }: {
  variant?: "wordmark" | "symbol";
  size?: "default" | "large";
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const symbolOnly = variant === "symbol";

  return (
    <svg
      role="img"
      aria-label="Todai"
      viewBox={symbolOnly ? "0 0 36 32" : "0 0 150 32"}
      className={cn("shrink-0 text-foreground", size === "large" ? "h-12 w-auto" : "h-5 w-auto", className)}
    >
      <g className="fill-primary">
        <path d="M9 1 17 9 9 17 1 9Z" />
        <path d="M27 1 35 9 27 17 19 9Z" />
        <path d="M18 13 26 21 18 29 10 21Z" />
      </g>
      {!symbolOnly && <>
      <defs>
        {/* Keep the first mockup's lettering and reduce its stroke thickness. */}
        <filter id={`${id}-ink`} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="-1 0 0 0 1  0 -1 0 0 1  0 0 -1 0 1  0 0 0 1 0" />
          <feMorphology operator="erode" radius="10" />
        </filter>
        <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width="1536" height="1024" className="[mask-type:luminance]">
          <image href={typeof wordmark === "string" ? wordmark : wordmark.src} width="1536" height="1024" filter={`url(#${id}-ink)`} />
        </mask>
      </defs>
      <svg x="48" y="1" width="102" height="30" viewBox="158 350 1218 360">
        {/* Lowercase t matches the geometric lettering and reduced stroke thickness. */}
        <path d="M254 382H316V612Q316 646 350 646H386V704H348Q254 704 254 612ZM186 454H398V514H186Z" fill="currentColor" />
        <g mask={`url(#${id}-mask)`}>
          <path d="M450 0H1536V1024H400V440H450Z" fill="currentColor" />
        </g>
      </svg>
      </>}
    </svg>
  );
}
