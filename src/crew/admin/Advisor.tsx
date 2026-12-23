import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type {
  AiAdvice,
  DropRow,
  SalesReport,
  ServerMetrics,
  StockReport,
} from "../../domain/admin";
import type { OwnModel } from "../../services/adminService";
import { Field, Panel, Tag } from "./kit";
import { adminService } from "./service";

const MODEL_KEY = "crew-admin-own-model";
const NO_MODEL: OwnModel = { url: "", key: "", model: "" };
const readModel = (): OwnModel => {
  try {
    return {
      ...NO_MODEL,
      ...JSON.parse(window.localStorage.getItem(MODEL_KEY) ?? "{}"),
    };
  } catch {
    return NO_MODEL;
  }
};

/** What the advisor reads: totals and piece names, never a customer. */
export function advisorSignals({
  rangeDays,
  sales,
  stock,
  drops,
  searches,
  model,
}: {
  rangeDays: number;
  sales?: SalesReport;
  stock?: StockReport;
  drops: readonly DropRow[];
  searches: readonly { term: string; count: number }[];
  model?: ServerMetrics;
}): Record<string, unknown> {
  return {
    rangeDays,
    kpis: {
      revenueMinor: sales?.now.revenueMinor ?? 0,
      orders: sales?.now.orders ?? 0,
      paidOrders: sales?.now.paidOrders ?? 0,
      units: sales?.now.units ?? 0,
      customers: sales?.now.customers ?? 0,
      repeatCustomers: sales?.now.repeatCustomers ?? 0,
      conversionProxy: model?.kpis.conversionProxy ?? 0,
      lowStockSkus: stock?.low.length ?? 0,
      outOfStockSkus: stock?.out.length ?? 0,
      inventoryValueMinor: stock?.valueMinor ?? 0,
    },
    products: (sales?.products ?? []).slice(0, 20),
    drops: drops.map(({ name, ...drop }) => ({ label: name, ...drop })),
    searches: searches
      .slice(0, 20)
      .map((row) => ({ label: row.term, count: row.count })),
  };
}

const PRIORITY = { high: "Do first", medium: "Next", low: "Later" } as const;

/** Suggestions only. Nothing it says is applied by itself. */
export function Advisor({ signals }: { signals: Record<string, unknown> }) {
  const [question, setQuestion] = useState("");
  const [own, setOwn] = useState<OwnModel>(readModel);
  const saveOwn = (change: Partial<OwnModel>) => {
    const next = { ...own, ...change };
    setOwn(next);
    try {
      window.localStorage.setItem(MODEL_KEY, JSON.stringify(next));
    } catch {
      /* it still works until the page is closed */
    }
  };
  const advice = useMutation<AiAdvice, Error, void>({
    mutationFn: () => adminService.advise(signals, question.trim(), own),
  });

  return (
    <Panel
      title="Ask the advisor"
      note="It reads this period’s totals and the CREW playbook, never customer details. You decide what to do with it."
    >
      <form
        className="oc-filters"
        onSubmit={(event) => {
          event.preventDefault();
          advice.mutate();
        }}
      >
        <Field label="Your question, if you have one">
          <input
            value={question}
            maxLength={400}
            placeholder="How do we prepare for the next drop?"
            onChange={(event) => setQuestion(event.target.value)}
          />
        </Field>
        <button
          type="submit"
          className="oc-btn oc-btn--go"
          disabled={advice.isPending}
        >
          {advice.isPending ? "Reading the numbers…" : "Ask"}
        </button>
      </form>

      {advice.isError && (
        <p className="oc-problem" role="alert">
          The advisor didn’t answer: {advice.error.message}
        </p>
      )}
      {advice.data && (
        <div className="oc-advice" aria-live="polite">
          <p>{advice.data.summary}</p>
          <ol>
            {advice.data.recommendations.map((item) => (
              <li key={item.title}>
                <Tag tone={item.priority === "high" ? "on" : "plain"}>
                  {PRIORITY[item.priority] ?? item.priority}
                </Tag>
                <h3>{item.title}</h3>
                <p>{item.detail}</p>
                <small>
                  {item.horizon}. From: {item.evidence}
                </small>
              </li>
            ))}
          </ol>
          {advice.data.sources.length > 0 && (
            <details className="oc-more">
              <summary>What it read in the playbook</summary>
              {advice.data.sources.map((source) => (
                <p key={source.title}>
                  <strong>{source.title}</strong> {source.excerpt}
                </p>
              ))}
            </details>
          )}
        </div>
      )}

      <details className="oc-more">
        <summary>
          {own.url
            ? `Uses ${own.model || "your own model"}`
            : "Use your own AI"}
        </summary>
        <p className="oc-quiet">
          Any address that speaks OpenAI’s chat format works: OpenAI, Groq,
          OpenRouter, or Ollama on your own machine. The key stays in this
          browser. The server passes it on with your question and never saves
          it. Leave the address empty to use the built-in playbook.
        </p>
        <div className="oc-form">
          <Field label="Address">
            <input
              type="url"
              value={own.url}
              placeholder="https://api.groq.com/openai/v1/chat/completions"
              onChange={(event) => saveOwn({ url: event.target.value })}
            />
          </Field>
          <Field label="Model">
            <input
              value={own.model}
              placeholder="llama-3.3-70b-versatile"
              onChange={(event) => saveOwn({ model: event.target.value })}
            />
          </Field>
          <Field label="Key">
            <input
              type="password"
              autoComplete="off"
              value={own.key}
              onChange={(event) => saveOwn({ key: event.target.value })}
            />
          </Field>
        </div>
      </details>
    </Panel>
  );
}
