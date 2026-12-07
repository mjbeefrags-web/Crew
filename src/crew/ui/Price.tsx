import { formatPrice } from "../lib/money";

export function Price({
  amount,
  currency,
  compareAt,
  className = "",
}: {
  amount: number;
  currency: string;
  compareAt?: number;
  className?: string;
}) {
  if (compareAt && compareAt > amount)
    return (
      <span className={`price ${className}`}>
        <span className="visually-hidden">Sale price </span>
        {formatPrice(amount, currency)}{" "}
        <s>
          <span className="visually-hidden">Was </span>
          {formatPrice(compareAt, currency)}
        </s>
      </span>
    );
  return (
    <span className={`price ${className}`}>
      {formatPrice(amount, currency)}
    </span>
  );
}
