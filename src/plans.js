// Groundwork's plans. One list used by the public home page, the request form and the
// Platform page, so prices only change in one place.
export const PLANS = [
  { id: 'solo', name: 'Solo agent', price: 59, users: 1, extra: null, blurb: 'For one agent running their own business.' },
  { id: 'team', name: 'Team', price: 299, users: 10, extra: 15, blurb: 'For a team lead and up to 10 people.' },
  { id: 'brokerage', name: 'Brokerage', price: 599, users: 30, extra: 15, blurb: 'For a brokerage with up to 30 agents and staff.' },
];
export const planById = (id) => PLANS.find((p) => p.id === id) || null;

// Founding-member presale: about a third off, locked in for as long as the subscription stays
// active (the Stripe subscription keeps these prices). Set active: false to end the presale —
// new sign-ups then pay regular prices; founding members keep theirs.
export const FOUNDER = { active: true, name: 'Founding member', price: { solo: 39, team: 199, brokerage: 399 }, extra: 10 };
export const priceOf = (p, founder) => (p ? (founder ? FOUNDER.price[p.id] : p.price) : null);
export const extraOf = (p, founder) => (p?.extra ? (founder ? FOUNDER.extra : p.extra) : null);

// Monthly price for a plan at a given number of logins. Solo has no extra seats.
export function monthly(planId, users, founder = false) {
  const p = planById(planId);
  if (!p) return null;
  const over = Math.max(0, (users || 0) - p.users);
  return { price: priceOf(p, founder) + (p.extra ? over * extraOf(p, founder) : 0), over, overLimit: !p.extra && over > 0 };
}

// Commercial add-on: priced, shown on the home page as coming soon. Not sold at checkout
// until the full commercial CRM is built (flip `available` then and add it to billing).
export const COMMERCIAL = { available: false, price: { solo: 30, team: 100, brokerage: 200 } };
