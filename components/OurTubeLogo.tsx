import { Pacifico } from "next/font/google";

const curlyFont = Pacifico({
  subsets: ["latin"],
  weight: "400",
});

export function OurTubeLogo({ size = "md" }: { size?: "md" | "lg" }) {
  const textSize =
    size === "lg" ? "text-[34px] leading-none" : "text-[26px] leading-none";

  return (
    <span
      className={`${curlyFont.className} ${textSize} inline-block px-1 py-0.5 tracking-wide drop-shadow-[0_0_12px_rgba(16,185,129,0.28)]`}
    >
      <span className="ourtube-shine-white">Our</span>
      <span className="ourtube-shine-green">Tube</span>
    </span>
  );
}
