/** Email flow coverage check. Deterministic; flow types are matched by name and trigger. */
export type Flow = { name: string; status: string | null; trigger_type: string | null; archived: boolean };
export const FLOW_TYPES = [
  { key: "welcome", label: "Welcome series", why: "New subscribers are the warmest list; a welcome flow introduces the brand and the first offer.", match: /welcome|new subscriber|signup|sign up/i },
  { key: "abandoned_checkout", label: "Abandoned checkout", why: "People who started checkout were closest to buying.", match: /abandon(ed)? (checkout|cart)|checkout abandon|cart abandon|started checkout/i },
  { key: "abandoned_cart", label: "Added to cart", why: "Catches shoppers who added to cart but never reached checkout.", match: /added to cart|add to cart|atc/i },
  { key: "browse", label: "Browse abandonment", why: "Follows up product viewers, like ViewContent retargeting but by email.", match: /browse|viewed product|product view/i },
  { key: "post_purchase", label: "Post-purchase / thank you", why: "Builds the second order: usage tips, reviews, cross-sell.", match: /post.?purchase|thank you|order (confirmation|follow)|customer thank/i },
  { key: "winback", label: "Win-back", why: "Re-engages past customers who haven't ordered in a while.", match: /win.?back|re.?engage|lapsed|we miss you/i },
] as const;

export function flowCoverage(flows: Flow[]) {
  const active = flows.filter((f) => !f.archived);
  return FLOW_TYPES.map((t) => {
    const hits = active.filter((f) => t.match.test(f.name));
    const live = hits.filter((f) => (f.status ?? "").toLowerCase() === "live");
    return { key: t.key, label: t.label, why: t.why, state: live.length ? ("live" as const) : hits.length ? ("not_live" as const) : ("missing" as const), flows: hits.map((h) => h.name) };
  });
}
