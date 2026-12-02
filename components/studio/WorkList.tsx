"use client";

import Link from "next/link";
import { useState } from "react";
import type { WorkItem, WorkKind } from "@/data/studio";
import { Arrow, WorkThumb } from "./StudioParts";
import styles from "./studio.module.css";

const filters: { label: string; kind: WorkKind | "All" }[] = [
  { label: "All", kind: "All" },
  { label: "Ventures", kind: "Venture" },
  { label: "Products", kind: "Product" },
  { label: "Website concepts", kind: "Concept" },
];

export function WorkList({ items }: { items: WorkItem[] }) {
  const [active, setActive] = useState<WorkKind | "All">("All");
  const visible = active === "All" ? items : items.filter((item) => item.kind === active);

  return (
    <>
      <div className={styles.filters} role="group" aria-label="Filter work">
        {filters.map((filter) => {
          const count = filter.kind === "All" ? items.length : items.filter((item) => item.kind === filter.kind).length;
          return (
            <button key={filter.kind} type="button" aria-pressed={active === filter.kind} onClick={() => setActive(filter.kind)}>
              {filter.label} <span>{String(count).padStart(2, "0")}</span>
            </button>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">{visible.length} projects shown</p>
      <ol className={styles.workList}>
        {visible.map((item, index) => {
          const content = (
            <>
              <span className={styles.workIndex}>{String(index + 1).padStart(2, "0")}</span>
              <WorkThumb item={item} size="large" />
              <span className={styles.workMain}>
                <span className={styles.workName}>{item.name}</span>
                <span className={styles.workSummary}>{item.summary}</span>
              </span>
              <span className={styles.workTags}>
                <span className={styles.workKind} data-kind={item.kind}>{item.kind}</span>
                <span className={styles.workCategory}>{item.category}</span>
              </span>
              <span className={styles.rowArrow} aria-hidden="true">{item.href ? <Arrow /> : null}</span>
            </>
          );
          return (
            <li key={item.slug}>
              {item.href ? (
                item.external ? (
                  <a className={styles.workRow} href={item.href} target="_blank" rel="noopener noreferrer">
                    {content}<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <Link className={styles.workRow} href={item.href}>{content}</Link>
                )
              ) : (
                <div className={`${styles.workRow} ${styles.workRowStatic}`}>{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
