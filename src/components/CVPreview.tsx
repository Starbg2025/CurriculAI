import { forwardRef } from "react";
import type { CVData, Education, Experience } from "../types";
import { stripMarkdownLite } from "../lib/textCleanup";
import { defaultTemplate, type CvTemplate } from "../lib/templates";

interface CVPreviewProps {
  data: CVData;
  template?: CvTemplate;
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

function SectionTitle({ children, template, dark = false }: { children: string; template: CvTemplate; dark?: boolean }) {
  return (
    <h4
      className="mb-4 border-b pb-2 text-[11px] font-black uppercase tracking-[0.15em]"
      style={{
        color: dark ? "#FFFFFF" : template.primary,
        borderColor: dark ? "rgba(255,255,255,0.22)" : template.soft,
      }}
    >
      {children}
    </h4>
  );
}

function ExperienceBlock({ exp, template }: { exp: Experience; template: CvTemplate; key?: string }) {
  const dates = dateRange(exp.startDate, exp.endDate);
  const lines = descriptionLines(exp.description);

  return (
    <article>
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <p className="text-[13px] font-black text-[#202334]">{exp.position.trim() || "Expérience"}</p>
        {dates && (
          <p
            className="shrink-0 rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-tight"
            style={{ backgroundColor: template.soft, color: template.accent }}
          >
            {dates}
          </p>
        )}
      </div>
      {exp.company.trim() && <p className="mb-3 text-[11px] font-bold tracking-wide text-slate-500">{exp.company}</p>}
      {lines.length > 1 ? (
        <ul className="space-y-1.5 text-[11px] leading-[1.6] text-slate-600">
          {lines.map((line, index) => (
            <li key={index} className="flex gap-2">
              <span style={{ color: template.accent }}>•</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>
      ) : lines.length === 1 ? (
        <p className="text-[11px] leading-[1.6] text-slate-600">{lines[0]}</p>
      ) : null}
    </article>
  );
}

export const CVPreview = forwardRef<HTMLDivElement, CVPreviewProps>(({ data, template = defaultTemplate }, ref) => {
  const { personalInfo } = data;
  const experiences = data.experiences.filter(hasExperienceContent);
  const education = data.education.filter(hasEducationContent);
  const skills = data.skills.map((skill) => skill.trim()).filter(Boolean);
  const languages = data.languages.map((language) => language.trim()).filter(Boolean);
  const interests = data.interests.map((interest) => interest.trim()).filter(Boolean);
  const summary = stripMarkdownLite(personalInfo.summary).trim();
  const contactItems = [
    { label: "Courriel", value: personalInfo.email },
    { label: "Téléphone", value: personalInfo.phone },
    { label: "Ville", value: personalInfo.location },
    { label: "Site web", value: personalInfo.website },
  ].filter((item) => item.value.trim());

  if (template.layout === "minimal") {
    return (
      <div ref={ref} className="cv-page flex flex-col overflow-hidden bg-white font-sans text-[#202334] shadow-2xl">
        <header className="px-14 pb-8 pt-14">
          <div className="mb-6 h-1.5 w-24 rounded-full" style={{ backgroundColor: template.primary }} />
          <h1 className="font-serif text-5xl font-semibold leading-tight tracking-tight text-[#202334]">
            {personalInfo.fullName.trim() || "Ton nom"}
          </h1>
          <p className="mt-3 text-sm font-bold uppercase tracking-[0.18em]" style={{ color: template.accent }}>
            {personalInfo.jobTitle.trim() || "Poste visé à préciser"}
          </p>
          {contactItems.length > 0 && (
            <p className="mt-5 text-[11px] font-medium leading-relaxed text-slate-500">
              {contactItems.map((item) => item.value).join("  •  ")}
            </p>
          )}
        </header>

        <main className="flex flex-1 flex-col gap-10 px-14 pb-14">
          {summary && (
            <section>
              <SectionTitle template={template}>Profil</SectionTitle>
              <p className="whitespace-pre-wrap text-[12px] leading-[1.75] text-slate-600">{summary}</p>
            </section>
          )}

          <section>
            <SectionTitle template={template}>Expériences</SectionTitle>
            {experiences.length > 0 ? (
              <div className="space-y-8">
                {experiences.map((exp) => (
                  <ExperienceBlock key={exp.id} exp={exp} template={template} />
                ))}
              </div>
            ) : (
              <p className="text-[11px] italic leading-relaxed text-slate-400">
                Ajoute une expérience, un bénévolat ou un projet pour remplir cette section.
              </p>
            )}
          </section>

          <div className="grid grid-cols-2 gap-10">
            {education.length > 0 && (
              <section>
                <SectionTitle template={template}>Formation</SectionTitle>
                <div className="space-y-5">
                  {education.map((edu) => (
                    <div key={edu.id}>
                      {edu.degree.trim() && <p className="text-[11px] font-bold leading-tight text-[#202334]">{edu.degree}</p>}
                      {dateRange(edu.startDate, edu.endDate) && (
                        <p className="mt-1 text-[10px] font-bold" style={{ color: template.accent }}>
                          {dateRange(edu.startDate, edu.endDate)}
                        </p>
                      )}
                      {edu.school.trim() && <p className="mt-1 text-[10px] font-medium italic text-slate-500">{edu.school}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <SectionTitle template={template}>Compétences</SectionTitle>
              {skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {skills.map((skill, i) => (
                    <span
                      key={`${skill}-${i}`}
                      className="rounded-full px-2.5 py-1 text-[10px] font-semibold"
                      style={{ backgroundColor: template.soft, color: template.primary }}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] italic text-slate-400">Ajoute tes compétences dans le formulaire.</p>
              )}
              {languages.length > 0 && (
                <p className="mt-5 text-[10px] font-bold leading-relaxed text-slate-600">
                  Langues : {languages.join(" • ")}
                </p>
              )}
              {interests.length > 0 && (
                <p className="mt-2 text-[10px] font-bold leading-relaxed text-slate-500">
                  Intérêts : {interests.join(" • ")}
                </p>
              )}
            </section>
          </div>
        </main>
        <div className="h-2 w-full" style={{ backgroundColor: template.primary }} />
      </div>
    );
  }

  const dark = template.layout === "dark";
  const sidebarText = dark ? "#EDEBFF" : "#475569";
  const sidebarMuted = dark ? "#B9B4D8" : "#94A3B8";

  return (
    <div ref={ref} className="cv-page flex flex-col overflow-hidden bg-white font-sans text-[#202334] shadow-2xl">
      <header className="relative w-full overflow-hidden p-12" style={{ backgroundColor: template.primary }}>
        <div className="absolute -mr-20 -mt-20 right-0 top-0 h-64 w-64 rounded-full bg-white/15" />
        <div className="absolute -bottom-24 right-32 h-48 w-48 rounded-full bg-white/10" />
        <div className="relative z-10">
          <h1 className="mb-2 font-serif text-5xl font-semibold leading-tight tracking-tight" style={{ color: template.headerText }}>
            {personalInfo.fullName.trim() || "Ton nom"}
          </h1>
          <div className="flex items-center gap-4">
            <div className="h-[1px] w-12 bg-white/70" />
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-white/90">
              {personalInfo.jobTitle.trim() || "Poste visé à préciser"}
            </p>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[32%] flex-col gap-9 p-10" style={{ backgroundColor: template.sidebar }}>
          <section>
            <SectionTitle template={template} dark={dark}>Coordonnées</SectionTitle>
            {contactItems.length > 0 ? (
              <div className="space-y-3 text-[11px] font-medium" style={{ color: sidebarText }}>
                {contactItems.map((item) => (
                  <div key={item.label} className="flex flex-col gap-0.5">
                    <span className="text-[9px] uppercase" style={{ color: sidebarMuted }}>{item.label}</span>
                    <p className="break-all">{item.value}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] italic leading-relaxed" style={{ color: sidebarMuted }}>
                Ajoute ton courriel ou ton téléphone dans le formulaire.
              </p>
            )}
          </section>

          {skills.length > 0 && (
            <section>
              <SectionTitle template={template} dark={dark}>Compétences</SectionTitle>
              <div className="flex flex-wrap gap-2">
                {skills.map((skill, i) => (
                  <span
                    key={`${skill}-${i}`}
                    className="rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-sm"
                    style={{
                      backgroundColor: dark ? "rgba(255,255,255,0.10)" : "#FFFFFF",
                      color: dark ? "#FFFFFF" : template.primary,
                      border: dark ? "1px solid rgba(255,255,255,0.16)" : "1px solid #E5E7EB",
                    }}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </section>
          )}

          {education.length > 0 && (
            <section>
              <SectionTitle template={template} dark={dark}>Formation</SectionTitle>
              <div className="space-y-6">
                {education.map((edu) => {
                  const dates = dateRange(edu.startDate, edu.endDate);
                  return (
                    <div key={edu.id} className="relative pl-4">
                      <div className="absolute bottom-0 left-0 top-1 w-[2px] rounded-full" style={{ backgroundColor: template.accent }} />
                      {edu.degree.trim() && (
                        <p className="text-[11px] font-bold leading-tight" style={{ color: dark ? "#FFFFFF" : "#202334" }}>{edu.degree}</p>
                      )}
                      {dates && <p className="mt-1 text-[10px] font-bold" style={{ color: template.accent }}>{dates}</p>}
                      {edu.school.trim() && (
                        <p className="mt-1 text-[10px] font-medium italic" style={{ color: sidebarMuted }}>{edu.school}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {languages.length > 0 && (
            <section>
              <SectionTitle template={template} dark={dark}>Langues</SectionTitle>
              <div className="grid grid-cols-1 gap-2">
                {languages.map((lang, i) => (
                  <div key={`${lang}-${i}`} className="flex items-center gap-2">
                    <div className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: template.accent }} />
                    <p className="text-[10px] font-bold" style={{ color: sidebarText }}>{lang}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>

        <main className="flex flex-1 flex-col gap-11 bg-white p-12">
          {summary && (
            <section>
              <h4 className="mb-5 flex items-center gap-4 text-[12px] font-black uppercase tracking-widest" style={{ color: template.primary }}>
                <span>Profil</span>
                <span className="h-[1px] flex-1" style={{ backgroundColor: template.soft }} />
              </h4>
              <p className="whitespace-pre-wrap text-justify font-serif text-[13px] italic leading-[1.7] text-slate-600">{summary}</p>
            </section>
          )}

          <section>
            <h4 className="mb-6 flex items-center gap-4 text-[12px] font-black uppercase tracking-widest" style={{ color: template.primary }}>
              <span>Expériences</span>
              <span className="h-[1px] flex-1" style={{ backgroundColor: template.soft }} />
            </h4>
            {experiences.length > 0 ? (
              <div className="space-y-10">
                {experiences.map((exp) => (
                  <ExperienceBlock key={exp.id} exp={exp} template={template} />
                ))}
              </div>
            ) : (
              <p className="text-[11px] italic leading-relaxed text-slate-400">
                Ajoute une expérience, un bénévolat ou un projet pour remplir cette section.
              </p>
            )}
          </section>

          {interests.length > 0 && (
            <section className="mt-auto">
              <h4 className="mb-3 text-center text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Centres d'intérêt</h4>
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
                {interests.map((interest, i) => (
                  <span key={`${interest}-${i}`} className="text-[10px] font-bold uppercase tracking-tight" style={{ color: template.accent }}>
                    {interest}
                  </span>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>

      <div className="h-2 w-full" style={{ backgroundColor: template.primary }} />
    </div>
  );
});

CVPreview.displayName = "CVPreview";
