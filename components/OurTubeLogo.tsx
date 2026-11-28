import { Bebas_Neue } from "next/font/google";

const netflixFont = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
});

export function OurTubeLogo({ size = "md" }: { size?: "md" | "lg" }) {
  const textSize =
    size === "lg" ? "text-[42px] leading-none" : "text-[30px] leading-none";

  return (
    <span
      className={`${netflixFont.className} ${textSize} inline-block origin-left scale-y-110 tracking-[0.06em] uppercase netflix-shine-red drop-shadow-[0_2px_12px_rgba(229,9,20,0.4)]`}
    >
      GOUTHAMFLIX
    </span>
  );
}
