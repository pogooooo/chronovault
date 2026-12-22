// Postage is a public illustration determined by the sample number or the capsule ID.
// It is never derived from an encrypted photo, title, or message.
export function Brand() {
  return (
    <div className="brand">
      <svg
        viewBox="0 0 46 38"
        width="43"
        height="36"
        fill="none"
        aria-hidden="true"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <g transform="rotate(-10 25 18)">
          <rect x="11" y="8" width="31" height="23" rx="2.25" />
          <path d="m12 10 13 11q1.5 1 3 0l13-11M12 30l10-11m9 0 10 11" />
          <path d="M1 13h6m-4 6h4m-2 6h2" />
        </g>
      </svg>
      ChronoVault
    </div>
  );
}

export function Stamp({ index }: { index: number }) {
  return (
    <span className={'stamp print-' + index} aria-hidden="true">
      <i />
    </span>
  );
}

export function Postmark({ date }: { date: number }) {
  const d = new Date(date * 1000);
  const iso = [String(d.getFullYear()).slice(-2), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('.');
  return (
    <svg
      className="postmark"
      viewBox="0 0 151 93"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      aria-hidden
    >
      <circle cx="104" cy="46" r="41" />
      <circle cx="104" cy="46" r="37" strokeWidth=".7" />
      <path d="M75 35H133M75 56H133" />
      {[0, 1, 2, 3].map((n) => (
        <path key={n} d="M0 30Q10 24 25 30T52 30T75 30" transform={'translate(0 ' + n * 9 + ')'} />
      ))}
      <path d="M95 19h18l-9 7zM95 20v10h18V20" strokeWidth="1.2" />
      <g stroke="none" fill="currentColor" textAnchor="middle" fontFamily="Consolas, monospace">
        <text x="104" y="50" fontWeight="bold" fontSize="12">
          {iso}
        </text>
        <text x="104" y="69" fontSize="9" letterSpacing="1">
          VAULT
        </text>
      </g>
    </svg>
  );
}
