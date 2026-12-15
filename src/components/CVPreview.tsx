import { forwardRef } from "react";
import type { CVData, Education, Experience } from "../types";
import { stripMarkdownLite } from "../lib/textCleanup";

interface CVPreviewProps {
  data: CVData;
}

function hasExperienceContent(exp: Experience): boolean {
  return Boolean(
    exp.company.trim() ||
      exp.position.trim() ||
      exp.startDate.trim() ||
      exp.endDate.trim() ||
      exp.description.trim(),
  );
}

function hasEducationContent(edu: Education): boolean {
  return Boolean(edu.school.trim() || edu.degree.trim() || edu.startDate.trim() || edu.endDate.trim());
}

function dateRange(startDate: string, endDate: string): string {
  const start = startDate.trim();
  const end = endDate.trim();
  if (start && end) return `${start} — ${end}`;
  if (start) return `${start} — Présent`;
  return end;
}

function descriptionLines(description: string): string[] {
  return stripMarkdownLite(description)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

export const CVPreview = forwardRef<HTMLDivElement, CVPreviewProps>(({ data }, ref) => {
  const { personalInfo } = data;
  const experiences = data.experiences.filter(hasExperienceContent);
  const education = data.education.filter(hasEducationContent);
  const skills = data.skills.map((skill) => skill.trim()).filter(Boolean);
  const languages = data.languages.map((language) => language.trim()).filter(Boolean);
  const interests = data.interests.map((interest) => interest.trim()).filter(Boolean);
  const summary = stripMarkdownLite(personalInfo.summary).trim();
  const hasCoordinates = Boolean(
    personalInfo.email.trim() ||
      personalInfo.phone.trim() ||
      personalInfo.location.trim() ||
      personalInfo.website.trim(),
  );

  return (
    <div ref={ref} className="cv-page flex flex-col overflow-hidden bg-white font-sans text-slate-800 shadow-2xl">
      <div className="relative w-full overflow-hidden bg-[#3E4E50] p-12">
        <div className="absolute -mr-20 -mt-20 right-0 top-0 h-64 w-64 rounded-full bg-[rgba(136,158,129,0.18)]" />
        <div className="relative z-10">
          <h1 className="mb-2 font-serif text-5xl font-semibold leading-tight tracking-tight text-white">
            {personalInfo.fullName.trim() || "Ton nom"}
          </h1>
          <div className="flex items-center gap-4">
            <div className="h-[1px] w-12 bg-[#A9BE9F]" />
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[rgba(253,252,247,0.92)]">
              {personalInfo.jobTitle.trim() || "Poste visé à préciser"}
            </p>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[32%] flex-col gap-9 border-r border-stone-100 bg-[#F9F7F1] p-10">
          <section>
            <h4 className="mb-4 border-b border-[rgba(136,158,129,0.35)] pb-2 text-[11px] font-black uppercase tracking-[0.15em] text-[#3E4E50]">
              Coordonnées
            </h4>
            {hasCoordinates ? (
              <div className="space-y-3 text-[11px] font-medium text-slate-600">
                {personalInfo.email.trim() && (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase text-stone-400">Courriel</span>
                    <p className="break-all">{personalInfo.email}</p>
                  </div>
                )}
                {personalInfo.phone.trim() && (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase text-stone-400">Téléphone</span>
                    <p>{personalInfo.phone}</p>
                  </div>
                )}
                {personalInfo.location.trim() && (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase text-stone-400">Ville</span>
                    <p>{personalInfo.location}</p>
                  </div>
                )}
                {personalInfo.website.trim() && (
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase text-stone-400">Site web</span>
                    <p className="break-all">{personalInfo.website}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] italic leading-relaxed text-stone-400">
                Ajoute ton courriel ou ton téléphone dans le formulaire.
              </p>
            )}
          </section>

          {skills.length > 0 && (
            <section>
              <h4 className="mb-4 border-b border-[rgba(136,158,129,0.35)] pb-2 text-[11px] font-black uppercase tracking-[0.15em] text-[#3E4E50]">
                Compétences
              </h4>
              <div className="flex flex-wrap gap-2">
                {skills.map((skill, i) => (
                  <span
                    key={`${skill}-${i}`}
                    className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#3E4E50] shadow-sm"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </section>
          )}

          {education.length > 0 && (
            <section>
              <h4 className="mb-5 border-b border-[rgba(136,158,129,0.35)] pb-2 text-[11px] font-black uppercase tracking-[0.15em] text-[#3E4E50]">
                Formation
              </h4>
              <div className="space-y-6">
                {education.map((edu) => {
                  const dates = dateRange(edu.startDate, edu.endDate);
                  return (
                    <div key={edu.id} className="relative pl-4">
                      <div className="absolute bottom-0 left-0 top-1 w-[1px] bg-[#889E81]" />
                      {edu.degree.trim() && (
                        <p className="text-[11px] font-bold leading-tight text-slate-900">{edu.degree}</p>
                      )}
                      {dates && <p className="mt-1 text-[10px] font-bold text-[#6B8063]">{dates}</p>}
                      {edu.school.trim() && (
                        <p className="mt-1 text-[10px] font-medium italic text-stone-500">{edu.school}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {languages.length > 0 && (
            <section>
              <h4 className="mb-4 border-b border-[rgba(136,158,129,0.35)] pb-2 text-[11px] font-black uppercase tracking-[0.15em] text-[#3E4E50]">
                Langues
              </h4>
              <div className="grid grid-cols-1 gap-2">
                {languages.map((lang, i) => (
                  <div key={`${lang}-${i}`} className="flex items-center gap-2">
                    <div className="h-1 w-1 rounded-full bg-[#889E81]" />
                    <p className="text-[10px] font-bold text-slate-700">{lang}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>

        <main className="flex flex-1 flex-col gap-11 bg-white p-12">
          {summary && (
            <section>
              <h4 className="mb-5 flex items-center gap-4 text-[12px] font-black uppercase tracking-widest text-[#3E4E50]">
                <span>Profil</span>
                <span className="h-[1px] flex-1 bg-stone-100" />
              </h4>
              <p className="whitespace-pre-wrap text-justify font-serif text-[13px] italic leading-[1.7] text-slate-600">
                {summary}
              </p>
            </section>
          )}

          <section>
            <h4 className="mb-6 flex items-center gap-4 text-[12px] font-black uppercase tracking-widest text-[#3E4E50]">
              <span>Expériences</span>
              <span className="h-[1px] flex-1 bg-stone-100" />
            </h4>

            {experiences.length > 0 ? (
              <div className="space-y-10">
                {experiences.map((exp) => {
                  const dates = dateRange(exp.startDate, exp.endDate);
                  const lines = descriptionLines(exp.description);
                  return (
                    <article key={exp.id}>
                      <div className="mb-2 flex items-baseline justify-between gap-4">
                        <p className="text-[13px] font-black text-slate-900">
                          {exp.position.trim() || "Expérience"}
                        </p>
                        {dates && (
                          <p className="shrink-0 rounded-sm bg-[rgba(136,158,129,0.12)] px-2 py-0.5 text-[10px] font-black uppercase tracking-tight text-[#5F7557]">
                            {dates}
                          </p>
                        )}
                      </div>
                      {exp.company.trim() && (
                        <p className="mb-3 text-[11px] font-bold tracking-wide text-stone-500">{exp.company}</p>
                      )}
                      {lines.length > 1 ? (
                        <ul className="space-y-1.5 border-l border-stone-100 pl-4 text-[11px] leading-[1.6] text-slate-600">
                          {lines.map((line, index) => (
                            <li key={index} className="flex gap-2">
                              <span className="text-[#889E81]">•</span>
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      ) : lines.length === 1 ? (
                        <p className="border-l border-stone-100 pl-4 text-[11px] leading-[1.6] text-slate-600">{lines[0]}</p>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] italic leading-relaxed text-stone-400">
                Ajoute une expérience, un bénévolat ou un projet pour remplir cette section.
              </p>
            )}
          </section>

          {interests.length > 0 && (
            <section className="mt-auto">
              <h4 className="mb-3 text-center text-[10px] font-black uppercase tracking-[0.2em] text-stone-400">
                Centres d'intérêt
              </h4>
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
                {interests.map((interest, i) => (
                  <span key={`${interest}-${i}`} className="text-[10px] font-bold uppercase tracking-tight text-stone-500">
                    {interest}
                  </span>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>

      <div className="h-2 w-full bg-[#3E4E50]" />
    </div>
  );
});

CVPreview.displayName = "CVPreview";
