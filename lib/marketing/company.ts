// lib/marketing/company.ts — the details the legal pages need. Fill these in once the
// company is registered; the pages read sensibly (if less specifically) until then.
export const COMPANY = {
  brand: 'Firstword',
  legalName: '',            // e.g. 'Firstword Ltd' or 'Firstword LLC'
  address: '',              // registered address, one line
  registeredIn: '',         // e.g. 'England and Wales', 'Delaware, USA', 'Spain'
  governingLaw: '',         // usually the same place as registeredIn
  email: 'hello@firstword.io',
  updated: 'October 6, 2026',
};
export const operator = () => (COMPANY.legalName ? `${COMPANY.legalName}${COMPANY.address ? `, ${COMPANY.address}` : ''}` : COMPANY.brand);
