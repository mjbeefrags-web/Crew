import type { DemoOrder, OrderLine } from "../../domain/commerce";
import { formatPrice } from "./money";

/**
 * The receipt as a picture, drawn from the order itself (not a screenshot):
 * paper, the CREW mark, the pieces, totals, address and the barcode, at 2x
 * for a sharp phone screen. Used by the receipt's "Save" button.
 */
export async function receiptImage(
  order: DemoOrder,
  lineName: (line: OrderLine) => string,
  status: string,
): Promise<Blob> {
  const fonts = getComputedStyle(
    document.querySelector(".crew") ?? document.documentElement,
  );
  const display =
    fonts.getPropertyValue("--shout").trim() ||
    fonts.getPropertyValue("--display").trim() ||
    "sans-serif";
  const body =
    getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  await document.fonts?.ready;

  const width = 420;
  const pad = 32;
  const rows: Array<
    | {
        kind: "head" | "text" | "small" | "rule" | "gap" | "code";
        text?: string;
      }
    | { kind: "pair" | "total"; text: string; value: string }
  > = [
    { kind: "head", text: "CREW" },
    { kind: "small", text: "Order placed" },
    { kind: "small", text: new Date(order.createdAt).toLocaleString("en-GB") },
    { kind: "rule" },
    { kind: "pair", text: "Order", value: order.id.slice(0, 8).toUpperCase() },
    { kind: "pair", text: "Status", value: status },
    { kind: "rule" },
    ...order.lines.flatMap((line) => [
      {
        kind: "pair" as const,
        text: lineName(line),
        value:
          line.unitPrice === undefined
            ? ""
            : formatPrice(line.unitPrice * line.quantity, order.currency),
      },
      {
        kind: "small" as const,
        text: `${line.color}, ${line.size} × ${line.quantity}`,
      },
    ]),
    { kind: "rule" },
    {
      kind: "pair",
      text: "Subtotal",
      value: formatPrice(order.subtotal, order.currency),
    },
    {
      kind: "pair",
      text: "Delivery",
      value:
        order.delivery === 0
          ? "Free"
          : formatPrice(order.delivery, order.currency),
    },
    {
      kind: "total",
      text: "To pay in cash",
      value: formatPrice(order.total, order.currency),
    },
    { kind: "rule" },
    ...(order.address?.length
      ? [
          { kind: "small" as const, text: "Delivering to" },
          ...order.address.map((text) => ({ kind: "text" as const, text })),
          { kind: "gap" as const },
        ]
      : []),
    { kind: "code" },
    { kind: "small", text: "Thank you for wearing CREW." },
  ];
  const heights = {
    head: 52,
    text: 22,
    small: 20,
    rule: 22,
    gap: 10,
    code: 70,
    pair: 24,
    total: 34,
  };
  const height =
    pad * 2 + rows.reduce((sum, row) => sum + heights[row.kind], 0);

  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ink = canvas.getContext("2d")!;
  ink.scale(scale, scale);
  ink.fillStyle = "#f6f1e6";
  ink.fillRect(0, 0, width, height);
  ink.fillStyle = "#1a1420";
  ink.textBaseline = "top";

  let y = pad;
  const right = width - pad;
  const fit = (text: string, max: number) => {
    let out = text;
    while (out.length > 1 && ink.measureText(out).width > max)
      out = out.slice(0, -2) + "…";
    return out;
  };
  for (const row of rows) {
    switch (row.kind) {
      case "head":
        ink.font = `32px ${display}`;
        ink.textAlign = "center";
        ink.fillText(row.text!, width / 2, y);
        ink.textAlign = "left";
        break;
      case "small":
        ink.font = `13px ${body}`;
        ink.globalAlpha = 0.65;
        ink.textAlign =
          rows.indexOf(row) < 3 || row === rows.at(-1) ? "center" : "left";
        ink.fillText(
          row.text!,
          ink.textAlign === "center" ? width / 2 : pad,
          y,
        );
        ink.textAlign = "left";
        ink.globalAlpha = 1;
        break;
      case "text":
        ink.font = `15px ${body}`;
        ink.fillText(fit(row.text!, right - pad), pad, y);
        break;
      case "rule":
        ink.setLineDash([3, 4]);
        ink.beginPath();
        ink.moveTo(pad, y + 10);
        ink.lineTo(right, y + 10);
        ink.strokeStyle = "rgba(26, 20, 32, 0.35)";
        ink.stroke();
        ink.setLineDash([]);
        break;
      case "pair":
      case "total": {
        ink.font = `${row.kind === "total" ? "bold 18px" : "15px"} ${body}`;
        const value = "value" in row ? row.value : "";
        const valueWidth = ink.measureText(value).width;
        ink.fillText(fit(row.text, right - pad - valueWidth - 16), pad, y + 4);
        ink.textAlign = "right";
        ink.fillText(value, right, y + 4);
        ink.textAlign = "left";
        break;
      }
      case "code": {
        let x = (width - 150) / 2;
        for (const digit of order.id.replace(/[^0-9a-f]/gi, "").slice(0, 28)) {
          const bar = (parseInt(digit, 16) % 4) + 1;
          ink.fillRect(x, y + 6, bar, 48);
          x += bar + 2.5;
        }
        break;
      }
    }
    y += heights[row.kind];
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No image"))),
      "image/png",
    ),
  );
}

/** Share the picture where the device can, otherwise download it. */
export async function saveReceipt(blob: Blob, name: string) {
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "CREW order" });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError")
        return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  });
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "saved";
}
