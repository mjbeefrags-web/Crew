import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiAuthService,
  type AddressInput,
  type CustomerProfile,
} from "../../services/apiAuthService";
import { useUiStore } from "../../state/uiStore";

const EMPTY_ADDRESS: AddressInput = {
  label: "Home",
  full_name: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  region: "",
  postal_code: "",
  country_code: "US",
  is_default_shipping: false,
  is_default_billing: false,
};

function useProfile() {
  const client = useQueryClient();
  const notice = useUiStore((state) => state.showNotice);
  const query = useQuery({
    queryKey: ["customer-profile"],
    queryFn: apiAuthService.getProfile,
  });
  const saved = (message: string) => {
    void client.invalidateQueries({ queryKey: ["customer-profile"] });
    notice(message);
  };
  return { query, client, saved };
}

function PanelLoading() {
  return (
    <section className="account-card" role="status" aria-live="polite">
      <p className="store-eyebrow">CREWWW / ACCOUNT</p>
      <h2>Loading your profile.</h2>
    </section>
  );
}

function PanelError({ retry }: { retry: () => void }) {
  return (
    <section className="account-card" role="alert">
      <p className="store-eyebrow">CREWWW / ACCOUNT</p>
      <h2>We couldn’t load this.</h2>
      <p>Sign in again and try once more.</p>
      <button className="text-link" type="button" onClick={retry}>
        TRY AGAIN ↗
      </button>
    </section>
  );
}

export function ProfilePanel() {
  const { query, saved } = useProfile();
  const [draft, setDraft] = useState<{
    first_name: string;
    last_name: string;
    phone: string;
  } | null>(null);
  const mutation = useMutation({
    mutationFn: apiAuthService.updateProfile,
    onSuccess: () => saved("Profile saved."),
  });
  if (query.isPending) return <PanelLoading />;
  if (query.isError || !query.data)
    return <PanelError retry={() => void query.refetch()} />;
  const profile = query.data;
  const values = draft ?? {
    first_name: profile.first_name,
    last_name: profile.last_name,
    phone: profile.phone,
  };
  return (
    <section className="account-card">
      <p className="store-eyebrow">PROFILE / YOUR DETAILS</p>
      <h2>Your details.</h2>
      <form
        className="account-form-grid"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          mutation.mutate(values);
        }}
      >
        <label>
          EMAIL
          <input type="email" value={profile.email} readOnly aria-readonly />
        </label>
        <label>
          FIRST NAME
          <input
            value={values.first_name}
            onChange={(event) =>
              setDraft({ ...values, first_name: event.target.value })
            }
          />
        </label>
        <label>
          LAST NAME
          <input
            value={values.last_name}
            onChange={(event) =>
              setDraft({ ...values, last_name: event.target.value })
            }
          />
        </label>
        <label>
          PHONE
          <input
            type="tel"
            value={values.phone}
            placeholder="Add a contact number"
            onChange={(event) =>
              setDraft({ ...values, phone: event.target.value })
            }
          />
        </label>
        <button
          className="primary-store-button"
          type="submit"
          disabled={mutation.isPending}
        >
          {mutation.isPending ? "SAVING…" : "SAVE PROFILE ↗"}
        </button>
      </form>
      <p className="account-note">
        Your saved address book is in the Addresses tab. Default delivery and
        billing addresses are used at checkout.
      </p>
    </section>
  );
}

function AddressCard({
  address,
  profile,
}: {
  address: CustomerProfile["addresses"][number];
  profile: CustomerProfile;
}) {
  const { saved } = useProfile();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AddressInput>(address);
  const remove = useMutation({
    mutationFn: () => apiAuthService.deleteAddress(address.id),
    onSuccess: () => saved("Address removed."),
  });
  const changeDefault = useMutation({
    mutationFn: (kind: "shipping" | "billing") =>
      apiAuthService.setDefaultAddress(address.id, kind),
    onSuccess: () => saved("Default address updated."),
  });
  const edit = useMutation({
    mutationFn: () => apiAuthService.updateAddress(address.id, draft),
    onSuccess: () => {
      setEditing(false);
      saved("Address saved.");
    },
  });
  const isShipping = profile.default_shipping_address_id === address.id;
  const isBilling = profile.default_billing_address_id === address.id;
  return (
    <article className="profile-address">
      <div className="profile-address-head">
        <strong>{address.label}</strong>
        <span>
          {(isShipping || isBilling) && (
            <em>
              {[isShipping ? "Delivery" : "", isBilling ? "Billing" : ""]
                .filter(Boolean)
                .join(" · ")}
            </em>
          )}
        </span>
      </div>
      {editing ? (
        <AddressForm
          value={draft}
          onChange={setDraft}
          onSubmit={() => edit.mutate()}
          onCancel={() => setEditing(false)}
          busy={edit.isPending}
          submitLabel="SAVE ADDRESS ↗"
        />
      ) : (
        <>
          <p>
            {address.full_name}
            <br />
            {address.line1}
            {address.line2 ? `, ${address.line2}` : ""}
            <br />
            {address.city}
            {address.region ? `, ${address.region}` : ""} {address.postal_code}
            <br />
            {address.country_code}
            {address.phone ? ` · ${address.phone}` : ""}
          </p>
          <div className="address-actions">
            <button
              type="button"
              onClick={() => {
                setDraft(address);
                setEditing(true);
              }}
            >
              EDIT
            </button>
            <button
              type="button"
              onClick={() => changeDefault.mutate("shipping")}
              disabled={isShipping}
            >
              {isShipping ? "DELIVERY DEFAULT" : "MAKE DELIVERY DEFAULT"}
            </button>
            <button
              type="button"
              onClick={() => changeDefault.mutate("billing")}
              disabled={isBilling}
            >
              {isBilling ? "BILLING DEFAULT" : "MAKE BILLING DEFAULT"}
            </button>
            <button
              type="button"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              REMOVE
            </button>
          </div>
        </>
      )}
    </article>
  );
}

function AddressForm({
  value,
  onChange,
  onSubmit,
  onCancel,
  busy,
  submitLabel,
}: {
  value: AddressInput;
  onChange: (value: AddressInput) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  busy: boolean;
  submitLabel: string;
}) {
  const set = (key: keyof AddressInput, next: string | boolean) =>
    onChange({ ...value, [key]: next });
  const field = (label: string, key: keyof AddressInput, placeholder = "") => (
    <label key={key}>
      {label}
      <input
        value={String(value[key])}
        placeholder={placeholder}
        onChange={(event) => set(key, event.target.value)}
      />
    </label>
  );
  return (
    <form
      className="account-form-grid address-form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {field("LABEL", "label", "Home / Studio")}
      {field("FULL NAME", "full_name")}
      {field("PHONE", "phone", "Optional")}
      {field("ADDRESS LINE 1", "line1")}
      {field("ADDRESS LINE 2", "line2", "Optional")}
      {field("CITY", "city")}
      {field("REGION", "region", "Optional")}
      {field("POSTCODE", "postal_code")}
      {field("COUNTRY CODE", "country_code", "US")}
      <label className="address-check">
        <input
          type="checkbox"
          checked={value.is_default_shipping}
          onChange={(event) => set("is_default_shipping", event.target.checked)}
        />
        USE AS DELIVERY DEFAULT
      </label>
      <label className="address-check">
        <input
          type="checkbox"
          checked={value.is_default_billing}
          onChange={(event) => set("is_default_billing", event.target.checked)}
        />
        USE AS BILLING DEFAULT
      </label>
      <button className="primary-store-button" type="submit" disabled={busy}>
        {busy ? "SAVING…" : submitLabel}
      </button>
      {onCancel && (
        <button className="text-link" type="button" onClick={onCancel}>
          CANCEL
        </button>
      )}
    </form>
  );
}

export function AddressBookPanel() {
  const { query, saved } = useProfile();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<AddressInput>(EMPTY_ADDRESS);
  const create = useMutation({
    mutationFn: () => apiAuthService.createAddress(draft),
    onSuccess: () => {
      setAdding(false);
      setDraft(EMPTY_ADDRESS);
      saved("Address saved.");
    },
  });
  if (query.isPending) return <PanelLoading />;
  if (query.isError || !query.data)
    return <PanelError retry={() => void query.refetch()} />;
  const profile = query.data;
  return (
    <section className="account-card">
      <p className="store-eyebrow">ADDRESS BOOK / YOUR PLACES</p>
      <h2>Saved places.</h2>
      <p>
        Add a delivery address once and use it again at checkout. You can keep
        separate delivery and billing defaults.
      </p>
      <div className="profile-address-list">
        {profile.addresses.length ? (
          profile.addresses.map((address) => (
            <AddressCard key={address.id} address={address} profile={profile} />
          ))
        ) : (
          <p className="account-note">
            No saved addresses yet. Add one to speed up checkout.
          </p>
        )}
      </div>
      {!adding ? (
        <button
          className="text-link"
          type="button"
          onClick={() => setAdding(true)}
        >
          ADD A NEW ADDRESS ↗
        </button>
      ) : (
        <AddressForm
          value={draft}
          onChange={setDraft}
          onSubmit={() => create.mutate()}
          onCancel={() => setAdding(false)}
          busy={create.isPending}
          submitLabel="ADD ADDRESS ↗"
        />
      )}
    </section>
  );
}
