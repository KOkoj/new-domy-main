import { useState } from "react";
export default function Advisor() {
  const [sent, set] = useState(false);
  return (
    <div className="advisor">
      <img
        alt="Lucie Kučerová"
        src="/images/home-concierge/lucie-portrait.png"
      />
      <h2>Osobní konzultace s Lucií a Lucou</h2>
      <p>
        Po–Pá 9–21 ·{" "}
        <a href="mailto:info@domyvitalii.cz">info@domyvitalii.cz</a>
      </p>
      <a className="cta" href="/book-call">
        Domluvit konzultaci
      </a>
      {sent ? (
        <p role="status">
          Děkujeme za vyzkoušení formuláře. V této ukázce se zpráva neodesílá.
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            set(true);
          }}
        >
          <label>
            Váš e-mail
            <input required type="email" autoComplete="email" name="email" />
          </label>
          <label>
            Co vás zajímá?
            <textarea
              required
              rows={2}
              name="message"
              onChange={(e) =>
                e.target.setCustomValidity(
                  e.target.value.trim() ? "" : "Napište prosím svůj dotaz.",
                )
              }
            />
          </label>
          <button>Odeslat dotaz na zkoušku</button>
        </form>
      )}
    </div>
  );
}
