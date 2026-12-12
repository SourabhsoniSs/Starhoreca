import type { Product } from "../types/store";

interface ProductVisualProps {
  product: Product;
}

export function ProductVisual({ product }: ProductVisualProps) {
  const isCutout = product.imageMode === "cutout";

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden select-none ${
        isCutout ? "bg-[#F8FAFC]" : "bg-[#F3F4F6]"
      }`}
    >
      <img
        src={product.image}
        alt={product.imageAlt}
        loading="lazy"
        className={`h-full w-full transition-transform duration-300 group-hover:scale-105 ${
          isCutout ? "object-contain p-3.5" : "object-cover"
        }`}
      />
    </div>
  );
}
