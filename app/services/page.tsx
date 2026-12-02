import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Reveal } from "@/components/Reveal";
import { JsonLd } from "@/components/public-content/JsonLd";
import { Arrow, ServiceIcon, WorkThumb } from "@/components/studio/StudioParts";
import styles from "@/components/studio/studio.module.css";
import { expectations, goodFit, pricing, serviceGroups, studioFaqs } from "@/data/studio";
import { breadcrumbs } from "@/lib/public-seo/structured-data";
import { pageMetadata, publicUrl } from "@/lib/site-metadata";

export const metadata = pageMetadata({
  title: "Services | Websites, SEO, Care & Digital Products | Anthēon",
  description: "Website design, redesigns, SEO, ongoing care and digital products from Anthēon. Clear prices, considered work and a direct line to the people doing it.",
  path: "/services",
});

export default function ServicesPage() {
  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className={styles.page}>
        <section className={`site-container ${styles.hero}`} aria-labelledby="services-title">
          <p className="section-label">Anthēon / Services</p>
          <h1 id="services-title" className={styles.heroTitle}>What we do,<br /><span>done properly.</span></h1>
          <p className={styles.heroCopy}>Websites, the care and visibility that keep them working, and the software and ventures we build alongside. Pick whatever is closest and we’ll take it from there.</p>
          <div className={styles.heroActions}>
            <Link className={`${styles.pill} ${styles.pillPrimary}`} href="/contact">Tell us about your project <i aria-hidden="true" /></Link>
            <Link className={styles.pill} href="/work">See the work <i aria-hidden="true" /></Link>
          </div>
        </section>

        <section className={`site-container ${styles.block}`} aria-labelledby="help-title">
          <h2 id="help-title" className={styles.blockTitle}>What we can help with</h2>
          {serviceGroups.map((group, groupIndex) => (
            <section key={group.id} className={styles.group} aria-labelledby={`${group.id}-title`}>
              <div className={styles.groupHead}>
                <p className={styles.groupIndex}>{String(groupIndex + 1).padStart(2, "0")} /</p>
                <h3 id={`${group.id}-title`}>{group.title}</h3>
                <p>{group.intro}</p>
              </div>
              <ul className={styles.rows}>
                {group.rows.map((row, rowIndex) => (
                  <li key={row.title}>
                    <Reveal delay={rowIndex === 1 ? "short" : rowIndex === 2 ? "medium" : "none"} className={styles.row}>
                      <ServiceIcon name={row.icon} />
                      <div className={styles.rowMain}>
                        <h4>
                          <Link href={row.href} className={styles.rowLink}>{row.title}</Link>
                        </h4>
                        <p>{row.description}</p>
                      </div>
                      <div className={styles.rowMeta}>
                        {row.price ? <span className={styles.price}>{row.price}</span> : null}
                        {row.seenIn.length ? (
                          <div className={styles.seenIn}>
                            <span>Seen in</span>
                            <ul>
                              {row.seenIn.map((item) => (
                                <li key={item.slug}>
                                  {item.href && !item.external ? (
                                    <Link href={item.href} className={styles.seenLink} title={item.name}><WorkThumb item={item} /><span className="sr-only">{item.name}</span></Link>
                                  ) : (
                                    <span className={styles.seenLink} title={item.name}><WorkThumb item={item} /><span className="sr-only">{item.name}</span></span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>
                      <span className={styles.rowArrow} aria-hidden="true"><Arrow /></span>
                    </Reveal>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </section>

        <section className={`site-container ${styles.block}`} aria-labelledby="pricing-title">
          <div className={styles.splitHead}>
            <h2 id="pricing-title" className={styles.blockTitle}>Clear prices,<br /><span>no surprises.</span></h2>
            <p>The essentials are published. Anything larger, from software to ecommerce, is priced once we understand what it involves.</p>
          </div>
          <ol className={styles.priceList}>
            {pricing.map((item) => (
              <li key={item.step}>
                <Link href={item.href} className={styles.priceItem}>
                  <span className={styles.groupIndex}>{item.step} / {item.label}</span>
                  <span className={styles.priceTitle}>{item.title}</span>
                  <span className={styles.priceValue}>{item.value}<small>{item.cadence}</small></span>
                  <span className={styles.rowArrow} aria-hidden="true"><Arrow /></span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <section className={`site-container ${styles.block} ${styles.lists}`} aria-label="Working together">
          <div>
            <h2 className={styles.listTitle}>What you can expect</h2>
            <ul className={styles.checkList}>{expectations.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <div>
            <h2 className={styles.listTitle}>We’ll probably get on if…</h2>
            <ul className={styles.checkList}>{goodFit.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </section>

        <section className={`site-container ${styles.block}`} aria-labelledby="faq-title">
          <div className={styles.splitHead}>
            <h2 id="faq-title" className={styles.blockTitle}>Things people ask</h2>
          </div>
          <div className={styles.faqs}>
            {studioFaqs.map((faq) => (
              <details key={faq.question} className={styles.faq}>
                <summary>{faq.question}<span className={styles.faqIcon} aria-hidden="true" /></summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={`site-container ${styles.closing}`} aria-labelledby="closing-title">
          <h2 id="closing-title" className={styles.blockTitle}>Not sure which<br /><span>one it is?</span></h2>
          <div>
            <p>Tell us what you have and where you’d like to get to. We’ll point you in the right direction, even if that isn’t us.</p>
            <Link className={`${styles.pill} ${styles.pillPrimary}`} href="/contact">Start a conversation <i aria-hidden="true" /></Link>
          </div>
        </section>
      </main>
      <JsonLd data={{ "@context": "https://schema.org", "@graph": [{ "@type": "CollectionPage", "@id": publicUrl("/services#page"), name: "Anthēon services", url: publicUrl("/services"), about: { "@id": publicUrl("/#organisation") } }, breadcrumbs("Services", "/services")] }} />
      <Footer />
    </>
  );
}
