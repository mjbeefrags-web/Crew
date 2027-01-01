import { Link } from "react-router-dom";
import type { Product } from "../../domain/product";
import {
  editorialFor,
  hasBakedLabel,
  photoFor,
  photoSrcSet,
  productTitle,
} from "../data/editorial";
import { colourInStock, isSoldOut, unitPrice } from "../lib/catalog";
import { leadColour } from "../lib/lead";
import { preloadProductPage, useMorphLink } from "../lib/morph";
import { Price } from "./Price";
import { Picture } from "./Picture";

export function ProductCard({
  product,
  priority = false,
  colour: chosen,
}: {
  product: Product;
  priority?: boolean;
  /** Show this colourway, e.g. the one a shopper filtered by. */
  colour?: string;
}) {
  const editorial = editorialFor(product.slug);
  const colour =
    chosen && product.colors.some((item) => item.name === chosen)
      ? chosen
      : leadColour(product);
  const photo = photoFor(product.slug, colour, product.imageUrl);
  const soldOut = isSoldOut(product);
  const title = productTitle(product.name);
  const href = `/shop/${product.slug}`;
  const morph = useMorphLink();
  // A filtered colour carries over, so the product page opens on it too.
  const state = chosen && colour === chosen ? { colour } : undefined;
  return (
    <article className="card">
      <Link
        className="card-link"
        to={href}
        state={state}
        onClick={(event) => morph(event, href, state)}
        onPointerEnter={() => void preloadProductPage()}
        onFocus={() => void preloadProductPage()}
      >
        <span className="card-media" data-morph-source="">
          <Picture
            src={photo}
            sizes="(max-width: 559px) 50vw, (max-width: 899px) 33vw, 25vw"
          >
            <img
              className={`card-photo${hasBakedLabel(photo) ? " photo--crop-label" : ""}`}
              src={photo}
              srcSet={photoSrcSet(photo)}
              sizes="(max-width: 559px) 50vw, (max-width: 899px) 33vw, 25vw"
              alt={`${title}${colour ? ` in ${colour}` : ""}, back view`}
              width={800}
              height={1000}
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              decoding="async"
            />
          </Picture>
          {editorial && (
            <img
              className="card-art"
              src={editorial.artwork}
              alt=""
              aria-hidden="true"
              width={664}
              height={900}
              loading="lazy"
              decoding="async"
            />
          )}
          {soldOut && <span className="card-flag">Sold out</span>}
        </span>
        <span className="card-text">
          <span className="card-name">{title}</span>
          <Price
            className="card-price"
            amount={unitPrice(product)}
            currency={product.currency}
            compareAt={product.salePrice ? product.price : undefined}
          />
          {editorial && <span className="card-world">{editorial.world}</span>}
        </span>
      </Link>
      {product.colors.length > 0 && (
        <ul
          className="swatches swatches--sm"
          aria-label={`${product.colors.length} colours`}
        >
          {product.colors.map((item) => (
            <li
              key={item.name}
              title={item.name}
              style={{ background: item.value }}
              data-out={colourInStock(product, item.name) ? undefined : ""}
            >
              <span className="visually-hidden">{item.name}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
