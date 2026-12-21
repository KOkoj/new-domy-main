function Cypress({ x, y, h }) {
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + h / 70 + ")"}>
      <path
        fill="currentColor"
        d="M0 0v-8Q-6-10-4-33L-3-47 -2-46Q0-84 2-59L4-32Q7-10 1-8Z"
      />
      <path
        stroke="#faf7f1"
        strokeWidth=".7"
        d="M0-12l-2-9m2 3 2-9m-3 2-1-12m2 5 1-12"
      />
    </g>
  );
}
export default function Landscape() {
  return (
    <svg
      className="land"
      aria-hidden="true"
      viewBox="0 0 480 165"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
    >
      <circle cx="335" cy="65" r="37" fill="#d88257" stroke="none" />
      <path
        d="M0 133Q70 102 129 115T234 98L298 87Q331 81 354 90T433 92L480 81V165H0"
        fill="#faf8f3"
      />
      <path d="M25 133Q110 103 187 134M57 134Q120 115 176 138M95 136Q136 128 161 141M328 112Q405 88 480 100M372 112Q427 98 464 107" />
      <g fill="#faf8f3">
        <path d="M200 119V82L222 66H278L298 83V113Z" />
        <path d="M260 108V74L282 58L316 62L337 78V116Z" />
        <path d="M194 84L220 65L272 67L270 70L222 68L199 85ZM254 76L281 56L319 60L341 78L301 76L282 59Z" />
        <path d="M302 76V112M259 77H302M200 86H259M312 59V51H318V60" />
      </g>
      <path d="M207 80L253 81M218 73L263 74M288 61L318 64M293 65L324 68M298 69L330 72" />
      {[210, 226, 242, 268, 288, 309, 324].map((x) => (
        <path
          key={x}
          fill="currentColor"
          d={"M" + x + " " + (x < 250 ? 91 : 82) + "h4v8h-4z m0 16h4v9h-4z"}
        />
      ))}
      <path
        d="M277 110V98a4 4 0 018 0V110M279 87v-4h3v4Z"
        fill="currentColor"
      />
      {[
        [144, 122, 44],
        [161, 120, 67],
        [178, 118, 54],
        [351, 115, 69],
        [366, 116, 88],
        [384, 120, 55],
        [417, 118, 31],
        [427, 118, 39],
      ].map(([x, y, h]) => (
        <Cypress key={x} {...{ x, y, h }} />
      ))}
      <path fill="#faf8f3" d="M58 159Q239 68 480 130V165H58" />
      <path d="M116 159Q231 83 464 133M150 161Q262 84 445 140M204 159Q259 105 371 127M256 158Q286 119 367 136" />
      {Array.from({ length: 11 }, (_, i) => (
        <path
          key={i}
          d={
            "M" +
            (310 + i * 14) +
            " 161q-12-19 -" +
            (31 + i * 4) +
            " -" +
            (21 + i * 2)
          }
        />
      ))}
    </svg>
  );
}
