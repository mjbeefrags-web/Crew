import type { AdminCustomer } from "../../domain/admin";

/** Each role in the shop's words, and what it opens (backend core/rbac.py). */
export const ROLES: Record<string, { name: string; does: string }> = {
  owner: { name: "Owner", does: "Everything, including naming other owners" },
  administrator: {
    name: "Administrator",
    does: "Everything except naming an owner",
  },
  operations: {
    name: "Operations",
    does: "Orders, shipping, stock, analytics and the activity log",
  },
  content_manager: {
    name: "Content manager",
    does: "Pieces, prices, collections and the storefront. No orders",
  },
  support: {
    name: "Support",
    does: "Reads orders, customers and messages. Changes nothing",
  },
  customer: { name: "Customer", does: "Shops. No console" },
};

/** Older accounts carry "admin", which the API treats as administrator. */
export const roleKey = (role: string) =>
  role === "admin" ? "administrator" : role;

export const roleName = (role: string) =>
  ROLES[roleKey(role)]?.name ?? role.replaceAll("_", " ");

export const isCrew = (customer: AdminCustomer) =>
  roleKey(customer.role) !== "customer";

export const fullName = (customer: AdminCustomer) =>
  `${customer.firstName} ${customer.lastName}`.trim();
