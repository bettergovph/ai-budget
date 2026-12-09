/**
 * Community budget portals built on the transparency-portal kit
 * (bettergovph/transparency-portal), listed here so a district page can
 * point readers to the portal scoped to their area. A portal is listed when
 * it is live, shows the same FY2027 figures from this API, and names its
 * operator. Listing is discovery only: it does not imply BetterGov.ph runs
 * or endorses the portal, and district figures here stay undivided.
 */
export interface CommunityPortal {
  /** District id prefix the portal covers, e.g. "leg:quezon-city:". */
  districtPrefix: string;
  name: string;
  url: string;
  operator: string;
  blurb: string;
}

export const COMMUNITY_PORTALS: CommunityPortal[] = [
  {
    districtPrefix: 'leg:quezon-city:',
    name: 'Quezon City Budget Transparency Portal',
    url: 'https://quezon-city-budget.lovable.app',
    operator: 'Better Quezon City',
    blurb:
      'The same FY2027 budget scoped to Quezon City: its two DPWH district engineering offices and six legislative districts, with Senate committee report changes.',
  },
];

/** Community portals covering a legislative district id. */
export function communityPortalsForDistrict(districtId: string): CommunityPortal[] {
  return COMMUNITY_PORTALS.filter((p) => districtId.startsWith(p.districtPrefix));
}
