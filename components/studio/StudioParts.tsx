import Image from "next/image";
import type { ServiceRow, WorkItem } from "@/data/studio";
import styles from "./studio.module.css";

const icons: Record<ServiceRow["icon"], string> = {
  browser: "M3 5.5h18v13H3zM3 9h18M6 7.2h.01M8.5 7.2h.01",
  refresh: "M20 11a8 8 0 0 0-14.6-4.5M4 4v4h4M4 13a8 8 0 0 0 14.6 4.5M20 20v-4h-4",
  layers: "M12 3 3 8l9 5 9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3 21 21",
  shield: "M12 3 4.5 6v5.5c0 4.5 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5 7.5-9.5V6zM9 12l2.2 2.2L15.5 10",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z",
  spark: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
};

export function ServiceIcon({ name }: { name: ServiceRow["icon"] }) {
  return (
    <svg className={styles.serviceIcon} viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={icons[name]} />
    </svg>
  );
}

export function WorkThumb({ item, size = "small" }: { item: WorkItem; size?: "small" | "large" }) {
  const className = `${styles.thumb} ${size === "large" ? styles.thumbLarge : ""}`;
  if (item.image) {
    return (
      <span className={className} aria-hidden="true">
        <Image src={item.image} alt="" fill sizes={size === "large" ? "96px" : "40px"} />
      </span>
    );
  }
  return (
    <span className={`${className} ${styles.thumbMark}`} aria-hidden="true">
      {item.mark}
    </span>
  );
}

export function Arrow() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M3 12h18M14 5l7 7-7 7" />
    </svg>
  );
}
