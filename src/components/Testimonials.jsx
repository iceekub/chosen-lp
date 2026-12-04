import React from "react";
import { TESTIMONIALS } from "../data/testimonials";

const visible = TESTIMONIALS;

const Attribution = ({ t, centered }) => {
  const size = centered ? "w-16 h-16" : "w-12 h-12";
  return (
  <div
    className={`flex items-center gap-4 ${centered ? "justify-center" : ""}`}
  >
    {t.photo ? (
      <img
        src={t.photo}
        alt={t.name}
        className={`${size} rounded-full object-cover object-top border border-[#B4926C]/40`}
      />
    ) : (
      <div
        aria-hidden="true"
        className={`${size} rounded-full bg-[#B5D2AD]/60 border border-[#B4926C]/30 flex items-center justify-center font-serif text-lg text-[#2C4F37]`}
      >
        {t.name.charAt(0)}
      </div>
    )}
    <div className="text-left">
      <div className="font-bold text-[#15231B] leading-tight">{t.name}</div>
      <div className="text-sm text-[#716C61] font-light leading-snug">
        {[t.role, t.church].filter(Boolean).join(", ")}
      </div>
      {t.location && (
        <div className="text-sm text-[#716C61] font-light leading-snug">
          {t.location}
        </div>
      )}
    </div>
  </div>
  );
};

// One testimonial renders as a large centered pull quote. Two or more render
// as a card grid, so adding entries to data/testimonials.js needs no layout
// changes.
const Testimonials = () => {
  if (visible.length === 0) return null;
  const single = visible.length === 1;

  return (
    <section
      id="testimonials"
      className="relative z-10 py-12 md:py-16 px-6 md:px-12"
    >
      <div className="max-w-7xl mx-auto">
        {single ? (
          <figure className="text-center space-y-8 max-w-7xl mx-auto">
            <div
              aria-hidden="true"
              className="font-serif text-7xl leading-none text-[#B4926C]/60 h-8"
            >
              &ldquo;
            </div>
            {/* Paragraphs are separated by \n\n in the data. Each is balanced so
                its lines come out even; paragraphs after the first get a
                narrower measure so a long closing sentence breaks into
                three even lines instead of two long ones plus a stray word. */}
            <blockquote
              className="font-serif text-2xl md:text-3xl text-[#15231B] space-y-7"
              style={{ lineHeight: 1.3 }}
            >
              {visible[0].quote.split("\n\n").map((para, i) => (
                <p
                  key={i}
                  className={`[text-wrap:balance] ${
                    i > 0 ? "max-w-[52rem] mx-auto" : ""
                  }`}
                >
                  {para}
                </p>
              ))}
            </blockquote>
            <figcaption>
              <Attribution t={visible[0]} centered />
            </figcaption>
          </figure>
        ) : (
          <div
            className={`grid grid-cols-1 gap-8 ${
              visible.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3"
            }`}
          >
            {visible.map((t, i) => (
              <figure
                key={i}
                className="glass rounded-[2rem] p-8 flex flex-col justify-between gap-8"
              >
                <blockquote className="font-serif text-xl text-[#15231B] leading-snug whitespace-pre-line">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption>
                  <Attribution t={t} />
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default Testimonials;
