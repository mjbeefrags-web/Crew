import { useEffect, useMemo, useState, type FormEvent } from "react";
import { editorialFor } from "../../data/editorial";
import { Link, useSearchParams } from "react-router-dom";
import type { AdminProduct } from "../../../domain/admin";
import { dropColorways } from "../../../data/drops";
import type {
  NewProduct,
  ProductChanges,
} from "../../../services/adminService";
import { LOW_STOCK } from "../../../services/adminAnalytics";
import { useCan, useChange, useGroups, useProducts } from "../data";
import {
  collectionName,
  count,
  displayName,
  money,
  plural,
  slugify,
} from "../format";
import {
  Block,
  Choice,
  Confirm,
  Drawer,
  Empty,
  Field,
  PageHead,
  PiecePhoto,
  shopPhoto,
  Switch,
  Tag,
} from "../kit";
import { adminService } from "../service";
import { useConsoleStore } from "../store";

const MAX_IMAGE = 5_000_000;
const SHOP_SIZES = ["S", "M", "L", "XL"];

/** "1,000" or "999.50" in pounds, as the API's whole piastres. */
export function priceMinor(typed: string): number | null {
  const value = Number(typed.replace(/[,\s]/g, ""));
  return typed.trim() && Number.isFinite(value) && value >= 0
    ? Math.round(value * 100)
    : null;
}

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The photo couldn’t be read."));
    reader.readAsDataURL(file);
  });

function PhotoField({
  value,
  slug,
  onChange,
}: {
  value: string;
  slug?: string;
  onChange: (url: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
      return setProblem("Use a JPG, PNG or WebP photo.");
    if (file.size > MAX_IMAGE)
      return setProblem("The photo must be under 5 MB.");
    setBusy(true);
    try {
      onChange(await adminService.uploadImage(file.name, await readFile(file)));
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "The upload didn’t finish.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="oc-photo">
      {value ? (
        <img className="oc-piece" src={value} alt="" />
      ) : (
        <PiecePhoto slug={slug} />
      )}
      <Field
        label={busy ? "Uploading…" : "Photo"}
        hint={
          editorialFor(slug)
            ? "The shop shows its own photo set for this piece, so a new photo here won’t change its pages."
            : "JPG, PNG or WebP, under 5 MB."
        }
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => void pick(event.target.files?.[0])}
        />
      </Field>
      {problem && (
        <p className="oc-problem" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}

/** Collections by name: that is what the API stores on a piece. */
function CollectionField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { collections } = useGroups();
  const names = [
    ...new Set([
      ...(value ? [value] : []),
      ...(collections.data ?? []).map((item) => item.name),
    ]),
  ];
  return (
    <Field label="Collection">
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {!value && <option value="">Choose one</option>}
        {names.map((name) => (
          <option key={name} value={name}>
            {collectionName(name)}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** The footer of a form drawer: it asks before throwing work away. */
function useLeave(dirty: boolean, onClose: () => void) {
  const [asking, setAsking] = useState(false);
  return {
    asking: asking && dirty,
    ask: () => (dirty ? setAsking(true) : onClose()),
    stay: () => setAsking(false),
  };
}

function LeaveOrSave({
  leave,
  onClose,
  save,
  busy,
  disabled,
  form,
}: {
  leave: ReturnType<typeof useLeave>;
  onClose: () => void;
  save: string;
  busy: boolean;
  disabled?: boolean;
  form: string;
}) {
  if (leave.asking)
    return (
      <div className="oc-leave" role="alert">
        <strong>Leave without saving?</strong>
        <button type="button" className="oc-btn" onClick={leave.stay}>
          Keep editing
        </button>
        <button
          type="button"
          className="oc-btn oc-btn--bad is-solid"
          onClick={onClose}
        >
          Discard changes
        </button>
      </div>
    );
  return (
    <>
      <button type="button" className="oc-btn" onClick={leave.ask}>
        Close
      </button>
      <button
        type="submit"
        form={form}
        className="oc-btn oc-btn--go"
        disabled={busy || disabled}
      >
        {busy ? "Saving…" : save}
      </button>
    </>
  );
}

type Draft = {
  name: string;
  description: string;
  collection: string;
  imageUrl: string;
  price: string;
  onSale: boolean;
  featured: boolean;
  isNew: boolean;
  bestSeller: boolean;
};

const draftOf = (product: AdminProduct): Draft => ({
  name: product.name,
  description: product.description,
  collection: product.collection,
  imageUrl: product.imageUrl,
  price: String(product.priceMinor / 100),
  onSale: product.onSale,
  featured: product.featured,
  isNew: product.isNew,
  bestSeller: product.bestSeller,
});

/** Only what differs goes to the API, so nothing else can be overwritten. */
export function changesBetween(before: Draft, after: Draft): ProductChanges {
  const changes: ProductChanges = {};
  for (const key of [
    "name",
    "description",
    "collection",
    "imageUrl",
    "featured",
    "isNew",
    "bestSeller",
  ] as const)
    if (before[key] !== after[key])
      Object.assign(changes, { [key]: after[key] });
  const price = priceMinor(after.price);
  if (price !== null && price !== priceMinor(before.price))
    changes.priceMinor = price;
  if (before.onSale !== after.onSale)
    changes.status = after.onSale ? "active" : "draft";
  return changes;
}

function PieceDrawer({
  product,
  onClose,
}: {
  product: AdminProduct;
  onClose: () => void;
}) {
  const can = useCan();
  const [before] = useState(() => draftOf(product));
  const [draft, setDraft] = useState(before);
  const set = (change: Partial<Draft>) =>
    setDraft((current) => ({ ...current, ...change }));
  const changes = changesBetween(before, draft);
  const dirty = Object.keys(changes).length > 0;
  const leave = useLeave(dirty, onClose);
  const name = displayName(product.name);
  const save = useChange(
    (next: ProductChanges) => adminService.updateProduct(product.id, next),
    () => `${displayName(draft.name)} is saved.`,
  );
  const archive = useChange<void>(
    () => adminService.archiveProduct(product.id),
    () => `${name} is archived and off the shop.`,
  );
  const badPrice = priceMinor(draft.price) === null;
  const locked = !can("products.update");
  const stock = product.variants.reduce((sum, v) => sum + v.stockQuantity, 0);

  return (
    <Drawer
      title={name}
      note={
        <>
          {plural(stock, "piece")} in stock across{" "}
          {plural(product.variants.length, "size")}.{" "}
          <Link to={`/admin/inventory?q=${encodeURIComponent(product.name)}`}>
            Change stock
          </Link>
          {product.onSale && (
            <>
              {" or "}
              <Link to={`/shop/${product.slug}`}>see it in the shop</Link>
            </>
          )}
        </>
      }
      onClose={leave.ask}
      footer={
        locked ? (
          <p className="oc-quiet">Your role can read pieces, not edit them.</p>
        ) : (
          <LeaveOrSave
            leave={leave}
            onClose={onClose}
            save="Save changes"
            busy={save.isPending}
            disabled={!dirty || badPrice || draft.name.trim().length < 2}
            form="oc-piece"
          />
        )
      }
    >
      <form
        id="oc-piece"
        className="oc-form"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(changes, { onSuccess: onClose });
        }}
      >
        <fieldset disabled={locked}>
          <PhotoField
            value={draft.imageUrl}
            slug={product.slug}
            onChange={(imageUrl) => set({ imageUrl })}
          />
          <Field label="Name">
            <input
              value={draft.name}
              maxLength={200}
              required
              onChange={(event) => set({ name: event.target.value })}
            />
          </Field>
          <Field label="Description">
            <textarea
              rows={5}
              maxLength={4000}
              value={draft.description}
              onChange={(event) => set({ description: event.target.value })}
            />
          </Field>
          <CollectionField
            value={draft.collection}
            onChange={(collection) => set({ collection })}
          />
          <Field
            label="Price in EGP"
            hint={
              badPrice
                ? "Enter a number, such as 1000."
                : `Every size and colour gets this price.${
                    product.salePriceMinor
                      ? ` A sale price of ${money(product.salePriceMinor)} also applies; the console can’t change that one.`
                      : ""
                  }`
            }
          >
            <input
              inputMode="decimal"
              value={draft.price}
              aria-invalid={badPrice}
              onChange={(event) => set({ price: event.target.value })}
            />
          </Field>
          <Switch
            label="On sale in the shop"
            hint="Off hides it from shoppers and keeps its stock."
            checked={draft.onSale}
            onChange={(onSale) => set({ onSale })}
          />
          <Switch
            label="Featured"
            hint="Comes first in the shop’s own order."
            checked={draft.featured}
            onChange={(featured) => set({ featured })}
          />
          <Switch
            label="New"
            hint="Saved with the piece. The shop doesn’t show it yet."
            checked={draft.isNew}
            onChange={(isNew) => set({ isNew })}
          />
          <Switch
            label="Best seller"
            hint="Saved with the piece. The shop doesn’t show it yet."
            checked={draft.bestSeller}
            onChange={(bestSeller) => set({ bestSeller })}
          />
        </fieldset>
      </form>
      {can("products.delete") && (
        <section className="oc-block" aria-label="Archive">
          <h3>Archive</h3>
          <Confirm
            ask="Archive this piece"
            title={`Archive ${name}?`}
            confirm="Archive"
            busy={archive.isPending}
            onConfirm={() => archive.mutate(undefined, { onSuccess: onClose })}
          >
            It leaves the shop at once. Past orders keep it, and turning “On
            sale” back on returns it.
          </Confirm>
        </section>
      )}
    </Drawer>
  );
}

const BLANK = {
  name: "",
  slug: "",
  description: "",
  category: "",
  collection: "",
  imageUrl: "",
  price: "",
  stock: "0",
  sizes: SHOP_SIZES,
  colors: [dropColorways.find((c) => c.name === "Black") ?? dropColorways[0]],
  featured: false,
  publish: false,
};

function NewPiece({ onClose }: { onClose: () => void }) {
  const { categories } = useGroups();
  const [draft, setDraft] = useState(BLANK);
  const set = (change: Partial<typeof BLANK>) =>
    setDraft((current) => ({ ...current, ...change }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(BLANK);
  const leave = useLeave(dirty, onClose);
  const create = useChange(
    (input: NewProduct) => adminService.createProduct(input),
    (input) =>
      `${displayName(input.name)} is ${input.publish ? "on sale" : "saved as a draft"}.`,
  );
  const slug = draft.slug || slugify(draft.name);
  // With one category there is nothing to choose. With more, it is asked: the
  // API can't move a piece to another one later.
  const only = categories.data?.length === 1 ? categories.data[0].slug : "";
  const category = draft.category || only;
  const price = priceMinor(draft.price);
  const stock = Number(draft.stock);
  const problem = !draft.name.trim()
    ? "Give the piece a name."
    : !category
      ? "Choose a category."
      : !draft.collection
        ? "Choose a collection."
        : price === null
          ? "Set a price."
          : !draft.sizes.length
            ? "Choose at least one size."
            : !draft.colors.length
              ? "Choose at least one colour."
              : !Number.isInteger(stock) || stock < 0
                ? "Stock must be a whole number."
                : draft.publish && !draft.imageUrl
                  ? "Add a photo before putting it on sale."
                  : "";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (problem || price === null) return;
    create.mutate(
      {
        slug,
        name: draft.name.trim(),
        category,
        collection: draft.collection,
        description: draft.description.trim(),
        priceMinor: price,
        stockQuantity: stock,
        imageUrl: draft.imageUrl,
        sizes: draft.sizes,
        colors: draft.colors,
        featured: draft.featured,
        publish: draft.publish,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Drawer
      title="New piece"
      note="It stays a draft until you put it on sale."
      onClose={leave.ask}
      footer={
        <LeaveOrSave
          leave={leave}
          onClose={onClose}
          save={draft.publish ? "Put on sale" : "Save draft"}
          busy={create.isPending}
          disabled={Boolean(problem)}
          form="oc-new-piece"
        />
      }
    >
      <form id="oc-new-piece" className="oc-form" onSubmit={submit}>
        <PhotoField
          value={draft.imageUrl}
          onChange={(imageUrl) => set({ imageUrl })}
        />
        <Field label="Name">
          <input
            value={draft.name}
            maxLength={200}
            onChange={(event) => set({ name: event.target.value })}
          />
        </Field>
        <Field
          label="Web address"
          hint={`/shop/${slug || "name-of-the-piece"}. It can’t change later.`}
        >
          <input
            value={draft.slug}
            placeholder={slugify(draft.name)}
            maxLength={180}
            onChange={(event) =>
              set({ slug: event.target.value.toLowerCase() })
            }
            onBlur={() => set({ slug: slugify(draft.slug) })}
          />
        </Field>
        <Field label="Description">
          <textarea
            rows={4}
            maxLength={4000}
            value={draft.description}
            onChange={(event) => set({ description: event.target.value })}
          />
        </Field>
        <Field label="Category" hint="It can’t change later.">
          <select
            value={category}
            onChange={(event) => set({ category: event.target.value })}
          >
            {!category && <option value="">Choose one</option>}
            {(categories.data ?? []).map((item) => (
              <option key={item.id} value={item.slug}>
                {displayName(item.name)}
              </option>
            ))}
          </select>
        </Field>
        <CollectionField
          value={draft.collection}
          onChange={(collection) => set({ collection })}
        />
        <div className="oc-pair">
          <Field label="Price in EGP">
            <input
              inputMode="decimal"
              value={draft.price}
              onChange={(event) => set({ price: event.target.value })}
            />
          </Field>
          <Field label="Stock of each size">
            <input
              inputMode="numeric"
              value={draft.stock}
              onChange={(event) => set({ stock: event.target.value })}
            />
          </Field>
        </div>
        <fieldset className="oc-picks">
          <legend>Sizes</legend>
          {SHOP_SIZES.map((size) => (
            <label key={size}>
              <input
                type="checkbox"
                checked={draft.sizes.includes(size)}
                onChange={(event) =>
                  set({
                    sizes: SHOP_SIZES.filter((item) =>
                      item === size
                        ? event.target.checked
                        : draft.sizes.includes(item),
                    ),
                  })
                }
              />
              <span>{size}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="oc-picks">
          <legend>Colours</legend>
          {dropColorways.map((color) => (
            <label key={color.name}>
              <input
                type="checkbox"
                checked={draft.colors.some((item) => item.name === color.name)}
                onChange={(event) =>
                  set({
                    colors: dropColorways.filter((item) =>
                      item.name === color.name
                        ? event.target.checked
                        : draft.colors.some((c) => c.name === item.name),
                    ),
                  })
                }
              />
              <span>
                <i style={{ background: color.value }} aria-hidden="true" />
                {color.name}
              </span>
            </label>
          ))}
        </fieldset>
        <Switch
          label="Featured"
          hint="Comes first in the shop’s own order."
          checked={draft.featured}
          onChange={(featured) => set({ featured })}
        />
        <Switch
          label="Put on sale now"
          hint="Off saves it as a draft only the crew can see."
          checked={draft.publish}
          onChange={(publish) => set({ publish })}
        />
        {dirty && problem && <p className="oc-problem">{problem}</p>}
      </form>
    </Drawer>
  );
}

export default function Products() {
  const can = useCan();
  const notify = useConsoleStore((state) => state.notify);
  const [params, setParams] = useSearchParams();
  const products = useProducts();
  const [show, setShow] = useState("all");
  const pieceId = params.get("piece");
  const adding = params.has("new") && can("products.create");
  const editing = products.data?.find((item) => item.id === pieceId);

  const put = (key: "piece" | "new" | null, value = "") =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("piece");
      next.delete("new");
      if (key) next.set(key, value);
      return next;
    });
  // A link to a piece that no longer exists shouldn't fail in silence.
  useEffect(() => {
    if (pieceId && products.data && !editing)
      notify("failed", "That piece isn’t in the catalogue any more.");
  }, [pieceId, products.data, editing, notify]);

  const all = useMemo(() => products.data ?? [], [products.data]);
  const shown = all.filter(
    (item) => show === "all" || item.onSale === (show === "on"),
  );
  const onSale = all.filter((item) => item.onSale).length;
  return (
    <>
      <PageHead
        title="Products"
        note={
          products.data &&
          `${plural(all.length, "piece")}, ${count(onSale)} on sale`
        }
      >
        {can("products.create") && (
          <button
            type="button"
            className="oc-btn oc-btn--go"
            onClick={() => put("new", "1")}
          >
            New piece
          </button>
        )}
      </PageHead>
      <Choice
        label="Show"
        value={show}
        onChange={setShow}
        options={[
          { value: "all", name: "All", count: all.length },
          { value: "on", name: "On sale", count: onSale },
          { value: "off", name: "Not on sale", count: all.length - onSale },
        ]}
      />
      <Block query={products} rows={6}>
        {() =>
          shown.length ? (
            <ul className="oc-pieces">
              {shown.map((product) => {
                const stock = product.variants.reduce(
                  (sum, variant) => sum + variant.stockQuantity,
                  0,
                );
                const out = product.variants.filter(
                  (variant) => variant.stockQuantity <= 0,
                ).length;
                const low = product.variants.filter(
                  (variant) =>
                    variant.stockQuantity > 0 &&
                    variant.stockQuantity <= LOW_STOCK,
                ).length;
                return (
                  <li key={product.id}>
                    {shopPhoto(product.slug, product.imageUrl) ? (
                      <img
                        className="oc-piece"
                        src={shopPhoto(product.slug, product.imageUrl)}
                        alt=""
                        loading="lazy"
                      />
                    ) : (
                      <PiecePhoto slug={product.slug} />
                    )}
                    <div>
                      <h2>
                        <button
                          type="button"
                          onClick={() => put("piece", product.id)}
                        >
                          {displayName(product.name)}
                        </button>
                      </h2>
                      <p>
                        {money(product.salePriceMinor ?? product.priceMinor)}
                        {product.salePriceMinor && (
                          <>
                            {" "}
                            <s>{money(product.priceMinor)}</s>
                          </>
                        )}
                      </p>
                      <p>
                        {plural(stock, "piece")} in stock
                        {out > 0 && `, ${plural(out, "size")} sold out`}
                        {!out && low > 0 && `, ${plural(low, "size")} low`}
                      </p>
                      <p className="oc-tags">
                        <Tag tone={product.onSale ? "on" : "plain"}>
                          {product.onSale ? "On sale" : "Not on sale"}
                        </Tag>
                        {product.featured && <Tag>Featured</Tag>}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty title={all.length ? "None here" : "No pieces yet"}>
              {all.length
                ? "Switch the view to see the rest."
                : "Add the first one and it can go on sale today."}
            </Empty>
          )
        }
      </Block>
      {editing && !adding && (
        <PieceDrawer
          key={editing.id}
          product={editing}
          onClose={() => put(null)}
        />
      )}
      {adding && <NewPiece onClose={() => put(null)} />}
    </>
  );
}
