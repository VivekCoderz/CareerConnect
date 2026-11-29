import { Link } from "react-router-dom";
import { FEATURES } from "../../config/features";
import { LEVELS, PROGRAMS } from "../../pages/programs/programList";

// C07: the career programmes section on the home page, in the new home design.
// Renders nothing while the programmes flag is off. Reads programList.js, like the
// Courses menu and the list page (same slugs as the API).
export default function HomeProgramsSection() {
  if (!FEATURES.programs) return null;

  return (
    <section className="py-16 lg:py-24 bg-[#f7f9ff] border-y border-[#e6ebf5]" aria-labelledby="home-programmes-title">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col gap-10">
        <div className="e2h-reveal flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
          <div className="flex flex-col gap-3 max-w-2xl">
            <span className="text-[13px] font-extrabold text-amber-700 tracking-[.1em] uppercase">Career Accelerator Programmes</span>
            <h2 id="home-programmes-title" className="e2h-display m-0 text-[28px] sm:text-[38px] leading-[1.1] tracking-[-0.03em] font-bold text-[#0f1f4d]">
              Learn. Build. Get Industry-Ready.
            </h2>
            <p className="m-0 text-lg leading-relaxed text-slate-600">
              Don't just earn a degree. Build a career. Live training, at least two hands-on projects and a personal mentor, in 8–16 weeks.
            </p>
          </div>
          <Link
            to="/programs"
            className="self-start sm:self-auto inline-flex items-center min-h-[50px] px-6 rounded-[14px] bg-[#1e3a8a] text-white font-bold hover:bg-[#0f1f4d] no-underline whitespace-nowrap"
          >
            View all programmes →
          </Link>
        </div>

        <ul className="m-0 p-0 list-none grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PROGRAMS.map((p) => (
            <li key={p.slug} className="e2h-reveal">
              <Link
                to={`/programs/${p.slug}`}
                className="h-full rounded-[24px] p-6 bg-white border border-[#e6ebf5] hover:border-blue-300 hover:shadow-lg transition flex flex-col gap-4 no-underline"
              >
                <div className="flex flex-wrap gap-2">
                  <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-[#1e3a8a]">{p.duration}</span>
                  <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800">Live</span>
                </div>
                <span className="e2h-display text-xl font-bold text-slate-900">{p.title}</span>
                <span className="text-sm text-slate-500">{LEVELS.join(" · ")}</span>
                <span className="flex flex-wrap gap-1.5">
                  {p.tools.slice(0, 4).map((t) => (
                    <span key={t} className="text-[12px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">{t}</span>
                  ))}
                </span>
                <span className="mt-auto text-sm font-bold text-[#1e3a8a]">View programme →</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
