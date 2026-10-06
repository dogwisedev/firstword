// lib/marketing/pricing.ts — every price on the site, in one place.
// Each currency has its own price points (set by hand, not converted), so there's no
// exchange rate to manage: Stripe will charge exactly these amounts in that currency.
export const CURRENCIES = {
  USD: { symbol: '$', label: 'US dollars', vat: false },
  EUR: { symbol: '€', label: 'Euros', vat: true },
  GBP: { symbol: '£', label: 'Pounds', vat: true },
} as const;
export type Currency = keyof typeof CURRENCIES;

/** Every plan gets every feature. Plans differ only in how many people send (and how much hands-on help comes with it). */
export const FEATURES = [
  'Reply to new leads within a minute',
  'Email and text follow-up sequences that stop when they reply',
  'Unlimited contacts and sequences',
  'Your CRM, or a spreadsheet with automatic clean-up',
  'Start sequences from any field, like Status is Quoted',
  'Drag-and-drop email designer, or paste HTML from your AI',
  'Spam check before every marketing email goes out',
  'A/B testing that keeps the winner',
  'Personal fields and booking links in every message',
  'Sending hours in each customer’s own time zone',
  'Mailbox warm-up and sending limits that protect your reputation',
  'Unsubscribes and legal footers handled for you',
  'Every message logged on the customer’s record',
  'Reports and a live activity feed',
  'Team roles, invitations and audit log',
];

export type Plan = {
  id: 'solo' | 'team' | 'business'; name: string; who: string; senders: string;
  monthly: Record<Currency, number>; yearly: Record<Currency, number>;   // yearly = per month, billed yearly (2 months free)
  extraSender?: Record<Currency, number>; help: string; note?: string; featured?: boolean;
};

export const PLANS: Plan[] = [
  { id: 'solo', name: 'Solo', who: 'For one person doing their own follow-up.', senders: '1 sender',
    monthly: { USD: 39, EUR: 39, GBP: 35 }, yearly: { USD: 32, EUR: 32, GBP: 29 }, help: 'Email support',
    note: 'One person, the whole toolkit. A smaller business doesn’t deserve a smaller product.' },
  { id: 'team', name: 'Team', who: 'For a crew where everyone sends from their own inbox.', senders: 'Up to 5 senders', featured: true,
    monthly: { USD: 129, EUR: 129, GBP: 115 }, yearly: { USD: 107, EUR: 107, GBP: 96 }, extraSender: { USD: 25, EUR: 25, GBP: 22 }, help: 'Priority email support',
    note: 'Same tools as Business, for fewer people. You pay for seats, not for features we held back.' },
  { id: 'business', name: 'Business', who: 'For busy sales teams and multiple locations.', senders: 'Up to 15 senders',
    monthly: { USD: 299, EUR: 299, GBP: 269 }, yearly: { USD: 249, EUR: 249, GBP: 224 }, extraSender: { USD: 20, EUR: 20, GBP: 18 }, help: 'Onboarding call and phone support' },
];

/** EU visitors see euros, UK visitors pounds, everyone else dollars (they can switch). */
const EURO = new Set(['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK']);
export const currencyFor = (country: string | null): Currency => (country === 'GB' ? 'GBP' : country && EURO.has(country) ? 'EUR' : 'USD');
