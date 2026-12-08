import { useState } from "react";
import type { AdminProduct } from "../../../domain/admin";
import { adminService } from "../../../app/services";
import { formatMoneyMinor } from "../../../utils/formatMoneyMinor";

type Props = {
  products: AdminProduct[];
  currency: string;
  onChanged: () => void;
};

const empty = {
  name: "",
  slug: "",
  category: "hoodies",
  collection: "CREWWW / THE EDIT",
  description: "",
  price: "",
  stock: "12",
};

export function ProductManager({ products, currency, onChanged }: Props) {
  const [form, setForm] = useState(empty);
  const [photo, setPhoto] = useState<{ name: string; dataUrl: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // Category choices are a dropdown, not free text. Operators can add a new
  // category; it is remembered locally and then appears in the dropdown for
  // every later product.
  const CATEGORY_STORAGE_KEY = "crewww-admin-categories";
  const [extraCategories, setExtraCategories] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(CATEGORY_STORAGE_KEY) ?? "[]",
      );
      return Array.isArray(stored)
        ? stored.filter((v): v is string => typeof v === "string")
        : [];
    } catch {
      return [];
    }
  });
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState("");

  const categoryChoices = [
    ...new Set(
      [
        ...products.map((product) => product.category),
        ...extraCategories,
        form.category,
      ]
        .map((value) => (value ?? "").trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));

  const addCategory = () => {
    const value = newCategory.trim();
    if (!value) return;
    const next = [...new Set([...extraCategories, value])].sort((a, b) =>
      a.localeCompare(b),
    );
    setExtraCategories(next);
    try {
      window.localStorage.setItem(CATEGORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* best-effort persistence */
    }
    set("category", value);
    setNewCategory("");
    setAddingCategory(false);
  };

  const set = (key: keyof typeof empty, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const slugify = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const imageUrl = photo
        ? await adminService.uploadImage(photo.name, photo.dataUrl)
        : "";
      await adminService.createProduct({
        name: form.name,
        slug: form.slug || slugify(form.name),
        category: form.category,
        collection: form.collection,
        description: form.description,
        priceMinor: Math.round(Number(form.price) * 100),
        stockQuantity: Number(form.stock),
        imageUrl,
        sizes: ["XS", "S", "M", "L", "XL"],
        colors: [{ name: "Black", value: "#171719" }],
      });
      setForm(empty);
      setPhoto(null);
      setMessage(`${form.name} is live in the shop.`);
      onChanged();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not add the product.",
      );
    } finally {
      setBusy(false);
    }
  };

  const archive = async (product: AdminProduct) => {
    setBusy(true);
    try {
      await adminService.archiveProduct(product.id);
      setMessage(`${product.name} removed from sale.`);
      onChanged();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not remove the product.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="admin-products" aria-label="Product control">
      <div className="admin-ai-heading">
        <div>
          <p className="store-eyebrow">CATALOGUE CONTROL / FULL ACCESS</p>
          <h2>Ship the next arrival yourself.</h2>
          <p className="admin-ai-intro">
            Add a piece with its story, price, stock and photo. Remove anything
            that should stop selling without losing its order history.
          </p>
        </div>
      </div>

      <div className="admin-product-layout">
        <form className="admin-product-form" onSubmit={submit}>
          <label>
            <span>NAME</span>
            <input
              required
              value={form.name}
              onChange={(event) => set("name", event.target.value)}
            />
          </label>
          <label>
            <span>SLUG / OPTIONAL</span>
            <input
              value={form.slug}
              onChange={(event) => set("slug", event.target.value)}
              placeholder="auto-from-name"
            />
          </label>
          <div className="admin-product-row">
            <label>
              <span>CATEGORY</span>
              <select
                required
                aria-label="Category"
                value={form.category}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "__add_category__") {
                    setAddingCategory(true);
                    return;
                  }
                  set("category", value);
                }}
              >
                {categoryChoices.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice}
                  </option>
                ))}
                <option value="__add_category__">+ Add category…</option>
              </select>
              {addingCategory && (
                <span className="admin-add-category">
                  <input
                    value={newCategory}
                    placeholder="New category name"
                    aria-label="New category name"
                    onChange={(event) => setNewCategory(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addCategory();
                      }
                    }}
                  />
                  <button type="button" onClick={addCategory}>
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCategory(false);
                      setNewCategory("");
                    }}
                  >
                    Cancel
                  </button>
                </span>
              )}
            </label>
            <label>
              <span>COLLECTION</span>
              <input
                required
                value={form.collection}
                onChange={(event) => set("collection", event.target.value)}
              />
            </label>
          </div>
          <label>
            <span>STORY</span>
            <textarea
              value={form.description}
              onChange={(event) => set("description", event.target.value)}
              rows={3}
            />
          </label>
          <div className="admin-product-row">
            <label>
              <span>PRICE</span>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(event) => set("price", event.target.value)}
              />
            </label>
            <label>
              <span>STOCK PER VARIANT</span>
              <input
                required
                type="number"
                min="0"
                value={form.stock}
                onChange={(event) => set("stock", event.target.value)}
              />
            </label>
          </div>
          <label>
            <span>PRODUCT PHOTO</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () =>
                  setPhoto({
                    name: file.name,
                    dataUrl:
                      typeof reader.result === "string" ? reader.result : "",
                  });
                reader.readAsDataURL(file);
              }}
            />
          </label>
          {photo?.dataUrl && (
            <img
              className="admin-product-preview"
              src={photo.dataUrl}
              alt="New arrival preview"
            />
          )}
          <button
            className="primary-store-button"
            type="submit"
            disabled={busy}
          >
            {busy ? "PUBLISHING…" : "ADD NEW ARRIVAL ↗"}
          </button>
          {message && (
            <p className="admin-product-message" role="status">
              {message}
            </p>
          )}
        </form>

        <div className="admin-product-list">
          {products.map((product) => (
            <article key={product.id} className="admin-product-item">
              {product.imageUrl ? (
                <img src={product.imageUrl} alt="" loading="lazy" />
              ) : (
                <span className="admin-product-no-image" aria-hidden="true">
                  ◌
                </span>
              )}
              <div>
                <span>{product.collection}</span>
                <strong>{product.name}</strong>
                <small>
                  {formatMoneyMinor(product.priceMinor, currency)} ·{" "}
                  {product.variants.reduce(
                    (sum, item) => sum + item.stockQuantity,
                    0,
                  )}{" "}
                  units
                </small>
              </div>
              <button
                type="button"
                onClick={() => void archive(product)}
                disabled={busy}
              >
                REMOVE
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
