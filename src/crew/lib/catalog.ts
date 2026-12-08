import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { catalogService } from "../../app/services";
import type { Product, ProductVariant } from "../../domain/product";
import type { ProductQuery } from "../../domain/service";

/**
 * One source of product truth for every CREW page: the catalogue service
 * (the FastAPI backend in API mode). Home, Shop, product pages, cart and
 * checkout all read through these hooks, so a price or stock change in the
 * backend shows up everywhere at once.
 */
export const catalogKeys = {
  list: (query: ProductQuery) => ["crew", "products", query] as const,
  all: ["crew", "products", "all"] as const,
  product: (slug: string) => ["crew", "product", slug] as const,
};

export function useProductList(query: ProductQuery) {
  return useQuery({
    queryKey: catalogKeys.list(query),
    queryFn: () => catalogService.listProducts(query),
    placeholderData: keepPreviousData,
  });
}

/** The whole live catalogue (the collection is five pieces today). */
export function useAllProducts() {
  return useQuery({
    queryKey: catalogKeys.all,
    queryFn: async () =>
      (await catalogService.listProducts({ pageSize: 48, sort: "featured" }))
        .items,
  });
}

export function useProduct(slug: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: catalogKeys.product(slug),
    queryFn: () => catalogService.getProduct(slug),
    enabled: Boolean(slug),
    // Arriving from a card, the catalogue is already cached: show that copy
    // at once (same API shape) while the product endpoint refreshes it.
    placeholderData: () =>
      client
        .getQueryData<Product[]>(catalogKeys.all)
        ?.find((product) => product.slug === slug),
  });
}

/** Garment sizes smallest first, whatever order the API lists them in. */
export const SIZE_ORDER = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "XXXL",
] as const;

export function sortSizes(sizes: readonly string[]): string[] {
  const rank = (size: string) => {
    const index = SIZE_ORDER.indexOf(
      size.toUpperCase() as (typeof SIZE_ORDER)[number],
    );
    return index === -1 ? SIZE_ORDER.length : index;
  };
  return [...sizes].sort((a, b) => rank(a) - rank(b));
}

export const unitPrice = (product: Product) =>
  product.salePrice ?? product.price;

export function variantFor(
  product: Product,
  colour: string | undefined,
  size: string | undefined,
): ProductVariant | undefined {
  return product.variants?.find(
    (variant) => variant.color === colour && variant.size === size,
  );
}

/**
 * Stock for one colour + size from the backend's variants. `undefined` means
 * the API did not report variants, so nothing is claimed either way.
 */
export function stockFor(
  product: Product,
  colour: string | undefined,
  size: string,
): number | undefined {
  if (!product.variants?.length || !colour) return undefined;
  const variant = variantFor(product, colour, size);
  return variant ? variant.stockQuantity : 0;
}

export function colourInStock(product: Product, colour: string): boolean {
  if (!product.variants?.length) return product.available;
  return product.variants.some(
    (variant) => variant.color === colour && variant.stockQuantity > 0,
  );
}

export const isSoldOut = (product: Product) =>
  product.variants?.length
    ? product.variants.every((variant) => variant.stockQuantity <= 0)
    : !product.available;
