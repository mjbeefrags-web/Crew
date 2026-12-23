import { NavLink } from "react-router-dom";

/** Sections of one page, each with its own address. */
export function Tabs({
  label,
  base,
  tabs,
}: {
  label: string;
  base: string;
  tabs: readonly { key: string; name: string }[];
}) {
  return (
    <nav className="oc-tabs" aria-label={label}>
      {tabs.map((tab, index) => (
        <NavLink key={tab.key} to={index ? `${base}/${tab.key}` : base} end>
          {tab.name}
        </NavLink>
      ))}
    </nav>
  );
}
