/**
 * Generic, original person graphic used on the welcome page.
 * It deliberately depicts nobody in particular.
 *
 * To use a real photo instead, put an image in `frontend/public/landing/`
 * (for example `person.webp`) and set PERSON_SRC below to "/landing/person.webp".
 * Only use photos you own or are licensed to use, of people who agreed to appear.
 */
const PERSON_SRC: string | undefined = undefined;

export function Person({ className = "" }: { className?: string }) {
  if (PERSON_SRC) {
    return <img className={className} src={PERSON_SRC} alt="" loading="lazy" />;
  }
  return (
    <svg className={className} viewBox="0 0 120 120" role="img" aria-label="Illustration of an analyst" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="ld-p-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1b3b5a" />
          <stop offset="1" stopColor="#0b1624" />
        </linearGradient>
        <linearGradient id="ld-p-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2dd4ff" stopOpacity=".95" />
          <stop offset="1" stopColor="#7c5cff" stopOpacity=".85" />
        </linearGradient>
        <clipPath id="ld-p-clip">
          <rect width="120" height="120" rx="28" />
        </clipPath>
      </defs>
      <g clipPath="url(#ld-p-clip)">
        <rect width="120" height="120" fill="url(#ld-p-bg)" />
        <circle cx="92" cy="26" r="34" fill="#2dd4ff" opacity=".12" />
        <path d="M14 128c2-26 20-40 46-40s44 14 46 40z" fill="url(#ld-p-body)" />
        <rect x="52" y="66" width="16" height="16" rx="6" fill="#d9e4f0" opacity=".9" />
        <circle cx="60" cy="48" r="20" fill="#e8eef6" />
        <path d="M40 46c0-14 9-22 21-22s20 8 20 20c-6-8-14-12-24-12-8 0-14 4-17 14z" fill="#0b1624" opacity=".85" />
      </g>
    </svg>
  );
}
