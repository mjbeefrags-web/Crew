import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { AdminProduct, AdminVariant } from "../../../domain/admin";
import { LOW_STOCK } from "../../../services/adminAnalytics";
import { useAudit, useCan, useChange, useStock } from "../data";
import { count, dayTime, displayName, money, plural } from "../format";
import {
  Block,
  Choice,
  Drawer,
  Empty,
  Field,
  Figure,
  Figures,
  PageHead,
  Panel,
  PiecePhoto,
  Table,
} from "../kit";
import { adminService } from "../service";

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"];
const bySize = (a: string, b: string) => {
  const at = (size: string) => {
    const index = SIZE_ORDER.indexOf(size.toUpperCase());
    return index < 0 ? SIZE_ORDER.length : index;
  };
  return at(a) - at(b) || a.localeCompare(b);
};

const level = (stock: number) =>
  stock <= 0 ? "out" : stock <= LOW_STOCK ? "low" : "ok";
const left = (stock: number) => (stock <= 0 ? "Sold out" : `${stock} left`);

const REASONS = {
  add: ["New stock arrived", "Customer return", "Counted by hand"],
  remove: ["Counted by hand", "Damaged", "Sample or gift"],
};

function AdjustDialog({
  variant,
  onClose,
}: {
  variant: AdminVariant;
  onClose: () => void;
}) {
  const [way, setWay] = useState<"add" | "remove">("add");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState(REASONS.add[0]);
  const audit = useAudit();
  const adjust = useChange(
    (delta: number) =>
      adminService.adjustStock(variant.id, delta, reason.trim()),
    (delta) =>
      `${displayName(variant.productName)}, ${variant.color} ${variant.size}: ${variant.stockQuantity + delta} in stock.`,
  );
  const size = Number(amount);
  const whole = Number.isInteger(size) && size > 0 && size <= 100_000;
  const delta = way === "add" ? size : -size;
  const after = variant.stockQuantity + delta;
  const problem = !amount
    ? ""
    : !whole
      ? "Enter a whole number, 1 or more."
      : after < 0
        ? `Only ${variant.stockQuantity} in stock.`
        : reason.trim().length < 3
          ? "Say why, in 3 letters or more."
          : "";
  const past = (audit.data?.items ?? [])
    .filter(
      (entry) =>
        entry.action === "inventory.adjust" && entry.resourceId === variant.id,
    )
    .slice(0, 5);

  return (
    <Drawer
      kind="dialog"
      title={`${variant.color}, ${variant.size}`}
      note={`${displayName(variant.productName)}. ${variant.stockQuantity} in stock now.`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="oc-btn" onClick={onClose}>
            Close
          </button>
          <button
            type="submit"
            form="oc-adjust"
            className="oc-btn oc-btn--go"
            disabled={!amount || Boolean(problem) || adjust.isPending}
          >
            {adjust.isPending
              ? "Saving…"
              : !amount || problem
                ? "Save stock"
                : `Set to ${after}`}
          </button>
        </>
      }
    >
      <form
        id="oc-adjust"
        className="oc-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (amount && !problem) adjust.mutate(delta, { onSuccess: onClose });
        }}
      >
        <Choice
          label="Add or remove"
          value={way}
          onChange={(value) => {
            const next = value as "add" | "remove";
            setWay(next);
            setReason(REASONS[next][0]);
          }}
          options={[
            { value: "add", name: "Add" },
            { value: "remove", name: "Remove" },
          ]}
        />
        <Field label="How many" hint={problem || undefined}>
          <input
            inputMode="numeric"
            value={amount}
            aria-invalid={Boolean(problem)}
            onChange={(event) => setAmount(event.target.value.trim())}
          />
        </Field>
        <Field label="Why" hint="Kept in the activity log with your name.">
          <input
            list="oc-reasons"
            maxLength={200}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <datalist id="oc-reasons">
          {REASONS[way].map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      </form>
      {past.length > 0 && (
        <section className="oc-block" aria-label="Earlier changes">
          <h3>Earlier changes</h3>
          <ul className="oc-past">
            {past.map((entry) => {
              const by = Number(entry.metadata.delta) || 0;
              return (
                <li key={entry.id}>
                  <b>
                    {by > 0 ? "+" : "−"}
                    {Math.abs(by)}
                  </b>
                  <span>{String(entry.metadata.reason ?? "")}</span>
                  <small>{dayTime(entry.createdAt)}</small>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </Drawer>
  );
}

/** Colours down, sizes across: the way stock is counted on a shelf. */
function StockGrid({
  product,
  onPick,
}: {
  product: AdminProduct;
  onPick?: (variant: AdminVariant) => void;
}) {
  const sizes = [...new Set(product.variants.map((v) => v.size))].sort(bySize);
  const colors = [...new Set(product.variants.map((v) => v.color))];
  const at = (color: string, size: string) =>
    product.variants.find((v) => v.color === color && v.size === size);
  return (
    <table className="oc-grid">
      <caption className="visually-hidden">
        Stock of {displayName(product.name)} by colour and size
      </caption>
      <thead>
        <tr>
          <th scope="col">
            <span className="visually-hidden">Colour</span>
          </th>
          {sizes.map((size) => (
            <th key={size} scope="col">
              {size}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {colors.map((color) => (
          <tr key={color}>
            <th scope="row">
              <i
                style={{
                  background: product.variants.find((v) => v.color === color)
                    ?.colorValue,
                }}
                aria-hidden="true"
              />
              {color}
            </th>
            {sizes.map((size) => {
              const variant = at(color, size);
              if (!variant) return <td key={size}>–</td>;
              const text = `${color}, ${size}: ${left(variant.stockQuantity)}`;
              return (
                <td key={size}>
                  {onPick ? (
                    <button
                      type="button"
                      data-level={level(variant.stockQuantity)}
                      aria-label={`${text}. Change stock`}
                      onClick={() => onPick(variant)}
                    >
                      {Math.max(0, variant.stockQuantity)}
                    </button>
                  ) : (
                    <span data-level={level(variant.stockQuantity)}>
                      {Math.max(0, variant.stockQuantity)}
                    </span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Inventory() {
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const { query, stock } = useStock();
  const [picked, setPicked] = useState<string | null>(null);
  const show = params.get("show") ?? "all";
  const words = params.get("q") ?? "";
  const set = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value && value !== "all") next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const matches = (variant: AdminVariant) =>
    `${variant.productName} ${displayName(variant.productName)} ${variant.sku} ${variant.color}`
      .toLowerCase()
      .includes(words.trim().toLowerCase());
  const products = useMemo(() => query.data ?? [], [query.data]);
  const variant = products
    .flatMap((product) => product.variants)
    .find((item) => item.id === picked);
  const adjust = can("inventory.adjust")
    ? (item: AdminVariant) => setPicked(item.id)
    : undefined;
  const short = (show === "out" ? stock?.out : stock?.low)?.filter(matches);
  const grids = products.filter((product) => product.variants.some(matches));

  return (
    <>
      <PageHead
        title="Inventory"
        note={
          adjust
            ? "Press any number to add or remove stock."
            : "Your role can read stock, not change it."
        }
      />
      <Block query={query} rows={8}>
        {() => (
          <>
            <Figures label="Stock now">
              <Figure
                label="Pieces in stock"
                value={count(stock?.units ?? 0)}
              />
              <Figure
                label="Worth at shop price"
                value={money(stock?.valueMinor ?? 0)}
              />
              <Figure
                label="Running low"
                value={count(stock?.low.length ?? 0)}
                note={`${LOW_STOCK} or fewer left`}
              />
              <Figure
                label="Sold out"
                value={count(stock?.out.length ?? 0)}
                note="sizes"
              />
            </Figures>
            {!can("products.view") && (
              <p className="oc-notice" role="note">
                These are the pieces on sale. Drafts need a role that can see
                products.
              </p>
            )}
            <div className="oc-filters">
              <Choice
                label="Show"
                value={show}
                onChange={(value) => set("show", value)}
                options={[
                  { value: "all", name: "By piece" },
                  { value: "low", name: "Low", count: stock?.low.length },
                  { value: "out", name: "Sold out", count: stock?.out.length },
                ]}
              />
              <Field label="Find a piece, colour or SKU">
                <input
                  type="search"
                  value={words}
                  autoComplete="off"
                  onChange={(event) => set("q", event.target.value)}
                />
              </Field>
            </div>
            {show === "all" ? (
              grids.length ? (
                <div className="oc-shelves">
                  {grids.map((product) => (
                    <Panel
                      key={product.id}
                      title={displayName(product.name)}
                      note={`${plural(
                        product.variants.reduce(
                          (sum, item) => sum + item.stockQuantity,
                          0,
                        ),
                        "piece",
                      )}${product.onSale ? "" : ", not on sale"}`}
                      action={
                        <PiecePhoto
                          slug={product.slug}
                          src={product.imageUrl}
                        />
                      }
                    >
                      <StockGrid product={product} onPick={adjust} />
                    </Panel>
                  ))}
                </div>
              ) : (
                <Empty title={words ? "No piece matches" : "No pieces yet"}>
                  {words
                    ? "Try a shorter word."
                    : "Stock appears once a piece is added under Products."}
                </Empty>
              )
            ) : (
              <Table
                label={show === "out" ? "Sold-out sizes" : "Low sizes"}
                rows={short ?? []}
                rowKey={(item) => item.id}
                empty={
                  <Empty
                    title={
                      show === "out"
                        ? "Nothing is sold out"
                        : "Nothing is running low"
                    }
                  />
                }
                columns={[
                  {
                    head: "Piece",
                    phone: "title",
                    cell: (item) => displayName(item.productName),
                  },
                  { head: "Colour", cell: (item) => item.color },
                  { head: "Size", cell: (item) => item.size },
                  { head: "SKU", cell: (item) => item.sku },
                  {
                    head: "In stock",
                    number: true,
                    cell: (item) => left(item.stockQuantity),
                  },
                  ...(adjust
                    ? [
                        {
                          head: "Change",
                          cell: (item: AdminVariant) => (
                            <button
                              type="button"
                              className="oc-btn"
                              aria-label={`Change stock of ${item.sku}`}
                              onClick={() => adjust(item)}
                            >
                              Change stock
                            </button>
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </>
        )}
      </Block>
      {variant && adjust && (
        <AdjustDialog
          key={variant.id}
          variant={variant}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  );
}
