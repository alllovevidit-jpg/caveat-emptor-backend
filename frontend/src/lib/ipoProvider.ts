export type IpoStatus = "current" | "upcoming" | "expected" | "listed";
export type IpoSegment = "Mainboard" | "SME";

export interface IpoItem {
  id: string;
  company: string;
  symbol?: string;
  segment: IpoSegment;
  status: IpoStatus;
  openDate: string | null;   // YYYY-MM-DD
  closeDate: string | null;  // YYYY-MM-DD
  listingDate?: string | null;
  priceBandLow: number | null;
  priceBandHigh: number | null;
  lotSize: number | null;
  issueSizeCr: number | null;
  subscriptionX?: number | null;
  gmp?: number | null;
  registrarName?: string;
  registrarUrl?: string;
  exchangeUrl?: string;
  sector: string;
  summary: string;
}

export interface IpoProviderResult {
  providerName: string;
  isSample: boolean;
  items: IpoItem[];
  officialLinks: Array<{ label: string; url: string; note: string }>;
}

export interface IpoProvider {
  load(): Promise<IpoProviderResult>;
}

export const FEATURE_GMP =
  ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_FEATURE_GMP ?? "") === "true";

export function formatRelativeBiddingChip(
  openDate: string | null,
  closeDate: string | null,
  todayIso: string,
  status: IpoStatus,
): string {
  if (status === "listed") return "Listed";
  if (!openDate || !closeDate) return "Dates TBA";

  const dayMs = 86_400_000;
  const today = Date.parse(`${todayIso}T00:00:00Z`);
  const open = Date.parse(`${openDate}T00:00:00Z`);
  const close = Date.parse(`${closeDate}T00:00:00Z`);
  if (!Number.isFinite(today) || !Number.isFinite(open) || !Number.isFinite(close)) {
    return "Dates TBA";
  }

  const diffOpen = Math.round((open - today) / dayMs);
  const diffClose = Math.round((close - today) / dayMs);

  if (diffOpen > 1) return `Opens in ${diffOpen} days`;
  if (diffOpen === 1) return "Opens tomorrow";
  if (diffOpen === 0 && diffClose > 0) return "Opens today";
  if (diffClose === 0) return "Closes today";
  if (diffClose === 1) return "Closes tomorrow";
  if (diffClose > 1) return `Closes in ${diffClose} days`;
  return "Closed";
}

export function minInvestment(item: IpoItem): number | null {
  if (item.priceBandHigh == null || item.lotSize == null) return null;
  return item.priceBandHigh * item.lotSize;
}

export const OFFICIAL_IPO_LINKS: Array<{ label: string; url: string; note: string }> = [
  { label: "NSE Current & Upcoming IPOs", url: "https://www.nseindia.com/market-data/all-upcoming-issues-ipo", note: "Official NSE primary market schedule" },
  { label: "BSE Public Issues", url: "https://www.bseindia.com/markets/PublicIssues/IPOIssues_new.aspx", note: "Official BSE IPO & SME listings" },
  { label: "SEBI DRHP / RHP Filings", url: "https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=3&ssid=15&smid=10", note: "Draft & Red Herring Prospectuses" },
  { label: "KFintech IPO Allotment", url: "https://ris.kfintech.com/ipostatus/", note: "Registrar allotment lookup" },
  { label: "MUFG Intime (Link Intime) Allotment", url: "https://in.mpms.mufg.com/Initial_Offer/public-issues.html", note: "Registrar allotment lookup" },
];

export class OfficialLinksIpoProvider implements IpoProvider {
  async load(): Promise<IpoProviderResult> {
    return {
      providerName: "Official Exchange & Registrar Links",
      isSample: false,
      items: [],
      officialLinks: OFFICIAL_IPO_LINKS,
    };
  }
}

export class SampleIpoProvider implements IpoProvider {
  async load(): Promise<IpoProviderResult> {
    const today = new Date().toISOString().slice(0, 10);
    const addDays = (d: number) => new Date(Date.parse(`${today}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
    return {
      providerName: "Sample Preview Provider (Dev Only)",
      isSample: true,
      officialLinks: OFFICIAL_IPO_LINKS,
      items: [
        {
          id: "sample-1",
          company: "Sample Industrial Power Ltd",
          segment: "Mainboard",
          status: "current",
          openDate: addDays(-1),
          closeDate: addDays(1),
          priceBandLow: 420,
          priceBandHigh: 442,
          lotSize: 33,
          issueSizeCr: 1850,
          subscriptionX: 2.4,
          sector: "Power & Utilities",
          registrarName: "KFintech",
          registrarUrl: "https://ris.kfintech.com/ipostatus/",
          exchangeUrl: "https://www.nseindia.com/market-data/all-upcoming-issues-ipo",
          summary: "Illustrative sample entry for layout verification when VITE_FEATURE_IPO=true.",
        },
        {
          id: "sample-2",
          company: "Sample Precision Components Ltd",
          segment: "SME",
          status: "upcoming",
          openDate: addDays(2),
          closeDate: addDays(4),
          priceBandLow: 165,
          priceBandHigh: 174,
          lotSize: 800,
          issueSizeCr: 68,
          sector: "Capital Goods",
          registrarName: "MUFG Intime",
          registrarUrl: "https://in.mpms.mufg.com/Initial_Offer/public-issues.html",
          exchangeUrl: "https://www.bseindia.com/markets/PublicIssues/IPOIssues_new.aspx",
          summary: "Illustrative SME sample entry for layout verification.",
        },
        {
          id: "sample-3",
          company: "Sample Logistics Networks Ltd",
          segment: "Mainboard",
          status: "expected",
          openDate: null,
          closeDate: null,
          priceBandLow: null,
          priceBandHigh: null,
          lotSize: null,
          issueSizeCr: 1200,
          sector: "Services",
          summary: "DRHP filed; dates and price band to be announced.",
        },
        {
          id: "sample-4",
          company: "Sample Healthcare Diagnostics Ltd",
          symbol: "SAMPLEHLTH",
          segment: "Mainboard",
          status: "listed",
          openDate: addDays(-14),
          closeDate: addDays(-12),
          listingDate: addDays(-7),
          priceBandLow: 580,
          priceBandHigh: 610,
          lotSize: 24,
          issueSizeCr: 940,
          subscriptionX: 11.8,
          sector: "Healthcare",
          summary: "Illustrative recently listed sample entry.",
        },
      ],
    };
  }
}
