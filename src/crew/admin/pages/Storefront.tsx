import { useState } from "react";
import { Link } from "react-router-dom";
import type { AdminGroup, AdminProduct } from "../../../domain/admin";
import { useCan, useChange, useGroups, useProducts } from "../data";
import { collectionName, displayName, money, plural, slugify } from "../format";
import {
  Block,
  Drawer,
  Empty,
  Field,
  PageHead,
  Panel,
  PiecePhoto,
  Switch,
} from "../kit";
import { adminService } from "../service";

/** Pages whose words and pictures are part of the site's code. */
const CODED = [
  { to: "/", name: "Home", what: "The black hole and the five drops" },
  { to: "/looks", name: "The lineup", what: "Looks and their pictures" },
  { to: "/about", name: "About", what: "The crew’s story" },
  {
    to: "/contact",
    name: "Contact",
    what: "The form is live; its words are fixed",
  },
];

function NewGroup({
  kind,
  onClose,
}: {
  kind: "collection" | "category";
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const slug = slugify(name);
  const create = useChange<void>(
    () =>
      kind === "category"
        ? adminService.createCategory({ name: name.trim(), slug })
        : adminService.createCollection({
            name: name.trim(),
            slug,
            description: description.trim(),
          }),
    () => `${name.trim()} is ready to use on a piece.`,
  );
  return (
    <Drawer
      kind="dialog"
      title={`New ${kind}`}
      note="It can’t be renamed or removed from the console."
      onClose={onClose}
      footer={
        <>
          <button type="button" className="oc-btn" onClick={onClose}>
            Close
          </button>
          <button
            type="submit"
            form="oc-group"
            className="oc-btn oc-btn--go"
            disabled={slug.length < 2 || create.isPending}
          >
            {create.isPending ? "Saving…" : `Add ${kind}`}
          </button>
        </>
      }
    >
      <form
        id="oc-group"
        className="oc-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (slug.length >= 2)
            create.mutate(undefined, { onSuccess: onClose });
        }}
      >
        <Field label="Name" hint={slug && `Address: ${slug}`}>
          <input
            value={name}
            maxLength={kind === "category" ? 120 : 160}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        {kind === "collection" && (
          <Field label="Description">
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
        )}
      </form>
    </Drawer>
  );
}

function Groups({
  title,
  kind,
  list,
}: {
  title: string;
  kind: "collection" | "category";
  list: ReturnType<typeof useGroups>["categories"];
}) {
  const can = useCan();
  const [adding, setAdding] = useState(false);
  return (
    <Panel
      title={title}
      action={
        can("content.update") && (
          <button
            type="button"
            className="oc-btn"
            onClick={() => setAdding(true)}
          >
            New {kind}
          </button>
        )
      }
    >
      <Block query={list} rows={2}>
        {(groups: AdminGroup[]) =>
          groups.length ? (
            <ul className="oc-plainlist">
              {groups.map((group) => (
                <li key={group.id}>
                  <strong>{collectionName(group.name)}</strong>
                  <small>{group.description || group.slug}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="oc-quiet">None yet.</p>
          )
        }
      </Block>
      {adding && <NewGroup kind={kind} onClose={() => setAdding(false)} />}
    </Panel>
  );
}

export default function Storefront() {
  const can = useCan();
  const products = useProducts();
  const { categories, collections } = useGroups();
  const feature = useChange(
    (product: AdminProduct) =>
      adminService.updateProduct(product.id, { featured: !product.featured }),
    (product) =>
      `${displayName(product.name)} is ${product.featured ? "no longer featured" : "featured"}.`,
  );
  return (
    <>
      <PageHead title="Storefront" note="What shoppers see, and in what order.">
        <Link className="oc-btn" to="/shop">
          Open the shop
        </Link>
      </PageHead>
      <Panel
        title="On the shop page"
        note="Featured pieces come first in the shop’s own order."
      >
        <Block query={products} rows={5}>
          {(all) => {
            const shown = all
              .filter((product) => product.onSale)
              .sort((a, b) => Number(b.featured) - Number(a.featured));
            const hidden = all.length - shown.length;
            return (
              <>
                {shown.length ? (
                  <ul className="oc-lineup">
                    {shown.map((product) => (
                      <li key={product.id}>
                        <PiecePhoto
                          slug={product.slug}
                          src={product.imageUrl}
                        />
                        <div>
                          <Link to={`/shop/${product.slug}`}>
                            {displayName(product.name)}
                          </Link>
                          <small>
                            {money(
                              product.salePriceMinor ?? product.priceMinor,
                            )}
                          </small>
                        </div>
                        <Switch
                          label="Featured"
                          checked={product.featured}
                          disabled={
                            !can("products.update") || feature.isPending
                          }
                          onChange={() => feature.mutate(product)}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty title="Nothing is on sale">
                    Turn a piece on under Products and it appears here.
                  </Empty>
                )}
                {hidden > 0 && (
                  <p className="oc-quiet">
                    {plural(hidden, "piece")} not on sale.{" "}
                    <Link to="/admin/products">See them under Products</Link>
                  </p>
                )}
              </>
            );
          }}
        </Block>
      </Panel>
      <div className="oc-halves">
        <Groups title="Collections" kind="collection" list={collections} />
        <Groups title="Categories" kind="category" list={categories} />
      </div>
      <Panel
        title="Pages the console can’t edit"
        note="Their words and pictures are part of the site’s code, so they change with a release."
      >
        <ul className="oc-plainlist">
          {CODED.map((page) => (
            <li key={page.to}>
              <Link to={page.to}>{page.name}</Link>
              <small>{page.what}</small>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
