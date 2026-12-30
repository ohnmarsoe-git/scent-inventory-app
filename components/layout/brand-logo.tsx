import Image from "next/image";

export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden>
      <Image
        src="/images/logo-circle-clean.png"
        alt=""
        width={136}
        height={136}
        sizes="56px"
        loading="eager"
      />
    </span>
  );
}

export function BrandBadge({ size = 280 }: { size?: number }) {
  return (
    <Image
      src="/images/logo-circle-clean.png"
      alt="Scent Syntax by OS"
      width={size}
      height={size}
      sizes={`${size}px`}
      fetchPriority="high"
      loading="eager"
    />
  );
}
