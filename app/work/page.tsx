import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { JsonLd } from "@/components/public-content/JsonLd";
import { WorkList } from "@/components/studio/WorkList";
import styles from "@/components/studio/studio.module.css";
import { workItems } from "@/data/studio";
import { breadcrumbs } from "@/lib/public-seo/structured-data";
import { pageMetadata, publicUrl } from "@/lib/site-metadata";

export const metadata = pageMetadata({
  title: "Work | Ventures, Products & Website Concepts | Anthēon",
  description: "Ventures, software and interactive website concepts from Anthēon Group. Explore what we’ve built and the directions we’ve designed.",
  path: "/work",
});

export default function WorkPage() {
  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className={styles.page}>
        <section className={`site-container ${styles.hero}`} aria-labelledby="work-title">
          <p className="section-label">Anthēon / Work</p>
          <h1 id="work-title" className={styles.heroTitle}>Things we’ve<br /><span>built.</span></h1>
          <p className={styles.heroCopy}>Our own ventures, the software behind them, and a collection of interactive website concepts for businesses in construction, heritage, automotive and events. Some of our work is private, so it isn’t all here.</p>
        </section>

        <section className={`site-container ${styles.block} ${styles.workBlock}`} aria-label="Projects">
          <WorkList items={workItems} />
          <p className={styles.note}>Website concepts are independent design explorations, shown as concepts rather than commissioned client projects.</p>
        </section>

        <section className={`site-container ${styles.closing}`} aria-labelledby="closing-title">
          <h2 id="closing-title" className={styles.blockTitle}>Got something<br /><span>in mind?</span></h2>
          <div>
            <p>A new website, a redesign or a product idea. Tell us about it and we’ll reply with an honest next step.</p>
            <div className={styles.heroActions}>
              <Link className={`${styles.pill} ${styles.pillPrimary}`} href="/contact">Tell us about your project <i aria-hidden="true" /></Link>
              <Link className={styles.pill} href="/services">See services <i aria-hidden="true" /></Link>
            </div>
          </div>
        </section>
      </main>
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [{ "@type": "CollectionPage", "@id": publicUrl("/work#page"), name: "Anthēon work", url: publicUrl("/work"), about: { "@id": publicUrl("/#organisation") } }, breadcrumbs("Work", "/work")] }} />
      <Footer />
    </>
  );
}
