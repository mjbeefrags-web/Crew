import { Link } from "react-router-dom";
import { useCommerceStore } from "../../state/commerceStore";
import { useAllProducts } from "../lib/catalog";
import { ProductCard } from "../ui/ProductCard";

/** The pieces you saved, for guests and members alike. */
export function SavedPieces() {
  const wishlist = useCommerceStore((state) => state.wishlist);
  const products = useAllProducts();
  const saved = (products.data ?? []).filter((product) =>
    wishlist.includes(product.id),
  );
  if (products.isPending && wishlist.length > 0)
    return <p role="status">Loading your saved pieces…</p>;
  if (saved.length === 0)
    return (
      <div className="state">
        <h2>Nothing saved yet</h2>
        <p>Save a piece from its page to find it here later.</p>
        <Link className="btn btn--light" to="/shop">
          Shop the collection
        </Link>
      </div>
    );
  return (
    <ul className="grid">
      {saved.map((product) => (
        <li key={product.id}>
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}
