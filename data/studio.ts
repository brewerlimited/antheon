import { concepts } from "./concepts";
import { ventures } from "./site";

/** Content for the /services and /work index pages. Prices mirror the published service pages. */

export type WorkKind = "Venture" | "Product" | "Concept";

export interface WorkItem {
  slug: string;
  name: string;
  summary: string;
  category: string;
  kind: WorkKind;
  href?: string;
  external?: boolean;
  image?: string;
  mark?: string;
}

const ventureItems: WorkItem[] = ventures.map((venture) => ({
  slug: venture.mark.toLowerCase(),
  name: venture.name,
  summary: venture.description,
  category: venture.category,
  kind: "Venture",
  href: venture.href || undefined,
  external: !!venture.href,
  mark: venture.mark,
}));

const productItems: WorkItem[] = [
  {
    slug: "recruitment-os",
    name: "Recruitment OS",
    summary: "An interactive exploration of construction recruitment: who is working, who is available and who fits the next job.",
    category: "Workforce Software",
    kind: "Product",
    href: "/recruitment-os",
    mark: "ROS",
  },
];

const conceptItems: WorkItem[] = concepts.map((concept) => ({
  slug: concept.slug,
  name: concept.name,
  summary: concept.summary,
  category: concept.category,
  kind: "Concept",
  href: `/concepts/${concept.slug}`,
  image: concept.image,
}));

const [commercialCoPilot, clearQuote, ...otherVentures] = ventureItems;

/** Ordered for the /work list: strongest, most distinct pieces first. */
export const workItems: WorkItem[] = [
  commercialCoPilot,
  conceptItems.find((item) => item.slug === "pioneer-bros")!,
  clearQuote,
  conceptItems.find((item) => item.slug === "paye")!,
  ...productItems,
  conceptItems.find((item) => item.slug === "boss-dog")!,
  ...otherVentures,
  ...conceptItems.filter((item) => !["pioneer-bros", "paye", "boss-dog"].includes(item.slug)),
];

const workBySlug = (slug: string) => workItems.find((item) => item.slug === slug)!;

export interface ServiceRow {
  title: string;
  description: string;
  icon: "browser" | "refresh" | "layers" | "search" | "shield" | "compass" | "spark" | "grid" | "flag";
  price?: string;
  href: string;
  seenIn: WorkItem[];
}

export interface ServiceGroup {
  id: string;
  title: string;
  intro: string;
  rows: ServiceRow[];
}

export const serviceGroups: ServiceGroup[] = [
  {
    id: "websites",
    title: "Websites & digital experiences",
    intro: "Considered websites, built new or rebuilt from something that no longer reflects the business behind it.",
    rows: [
      { title: "Website design & development", description: "A distinctive site with a clear enquiry route, as good on a phone as on a large screen.", icon: "browser", price: "£695 one-off", href: "/web-design", seenIn: ["pioneer-bros", "paye", "boss-dog", "gjl-brickwork"].map(workBySlug) },
      { title: "Website redesign", description: "Keep what works, rethink the rest, and plan the move so useful links aren’t lost.", icon: "refresh", href: "/website-redesign", seenIn: ["surefix-interiors", "pride-flooring", "intimate-detail"].map(workBySlug) },
      { title: "Product & interface design", description: "Interfaces for tools and platforms, focused on clarity and day-to-day usability.", icon: "layers", href: "/contact", seenIn: ["recruitment-os", "ccp", "cq"].map(workBySlug) },
    ],
  },
  {
    id: "visibility",
    title: "Visibility & ongoing care",
    intro: "The work after launch: keeping the site looked after and making it easier to find.",
    rows: [
      { title: "SEO monitoring & optimisation", description: "Technical checks, clearer service pages and measured improvements, without ranking promises.", icon: "search", price: "£149 / month", href: "/seo-services", seenIn: [] },
      { title: "Website management & hosting", description: "Managed hosting, updates and maintenance within an agreed scope, so it stays current.", icon: "shield", price: "£35 / month", href: "/website-care", seenIn: [] },
      { title: "Digital positioning", description: "Sharper messaging and structure, so an established business explains its value clearly online.", icon: "compass", href: "/contact", seenIn: ["hamilton-flooring", "eventco", "anchor-flooring"].map(workBySlug) },
    ],
  },
  {
    id: "ventures",
    title: "Products & ventures",
    intro: "The same capability we use to build our own businesses, offered selectively to partners.",
    rows: [
      { title: "Business software", description: "Focused tools for specialist industries, from commercial management to quote feedback.", icon: "grid", href: "/contact", seenIn: ["ccp", "cq", "recruitment-os"].map(workBySlug) },
      { title: "Venture & brand development", description: "Taking an idea from name and identity through to a working product and launch.", icon: "flag", href: "/contact", seenIn: ["ao", "gyp", "d"].map(workBySlug) },
      { title: "Prototypes & experiments", description: "Interactive proofs of concept to test an idea before committing to a full build.", icon: "spark", href: "/contact", seenIn: ["recruitment-os", "gjl-brickwork"].map(workBySlug) },
    ],
  },
];

export const pricing = [
  { step: "01", label: "Design & launch", title: "Website design & setup", value: "£695", cadence: "one-off", href: "/web-design" },
  { step: "02", label: "Ongoing care", title: "Management & hosting", value: "£35", cadence: "per month", href: "/website-care" },
  { step: "03", label: "Search visibility", title: "SEO monitoring & optimisation", value: "£149", cadence: "per month", href: "/seo-services" },
];

export const expectations = [
  "You speak directly with the people doing the work.",
  "Scope, pages and price are agreed before anything starts.",
  "Honest advice, including when a smaller change makes more sense.",
  "Work checked across phones, tablets and large screens before launch.",
];

export const goodFit = [
  "Your business is better than your website currently suggests.",
  "You care how you are perceived, not just that you are online.",
  "You would rather have fewer, well-considered pages than many thin ones.",
  "You want a long-term partner rather than a one-off handover.",
];

export const studioFaqs = [
  { question: "How much does a website cost?", answer: "Our published website package is £695 for design, build, responsive layouts and setup, with management and hosting at £35 per month. Ecommerce, complex integrations or substantial extra content are scoped separately." },
  { question: "Are the designs on the Work page client projects?", answer: "The website concepts are independent design explorations, shown as concepts rather than commissioned client projects. Ventures and products are businesses and tools developed within Anthēon Group." },
  { question: "Can you work with my existing website?", answer: "Often, yes. We review the platform, hosting and access first, then agree whether a focused improvement, ongoing care or a fuller redesign makes most sense." },
  { question: "Is SEO included with a new website?", answer: "Every build includes a sound page structure and metadata. Ongoing SEO monitoring and optimisation is a separate £149 per month service with priorities agreed for your site." },
  { question: "Do you take on software or product work?", answer: "Selectively. If you have a specialist tool or product in mind, tell us about the problem and the people it is for, and we’ll be honest about whether we’re the right fit." },
  { question: "Where are you based?", answer: "Buckinghamshire, United Kingdom. Conversations and project work take place online, so location isn’t a barrier." },
];
