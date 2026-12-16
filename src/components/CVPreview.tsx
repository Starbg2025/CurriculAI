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
  if (start && end) return `${start} – ${end}`;
  if (start) return `${start} – Présent`;
  return end;
}

function descriptionLines(description: string): string[] {
  return stripMarkdownLite(description)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

function SectionTitle({ children, color }: { children: string; color: string }) {
  return (
    <h3 className="border-b pb-1 text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color, borderColor: color }}>
      {children}
    </h3>
  );
}

export const CVPreview = forwardRef<HTMLDivElement, CVPreviewProps>(({ data, template = defaultTemplate }, ref) => {
  const { personalInfo } = data;
  const band = template.headerStyle === "bande";
  const experiences = data.experiences.filter(hasExperienceContent);
  const education = data.education.filter(hasEducationContent);
  const contact = [personalInfo.email, personalInfo.phone, personalInfo.location, personalInfo.website]
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" · ");

  const headerContent = (
    <>
      <h1 className="font-serif text-[30px] font-semibold leading-none" style={{ color: band ? template.headerText : "#1A1A1A" }}>
        {personalInfo.fullName.trim() || "Ton nom"}
      </h1>
      <p className="mt-2 text-[13px] font-semibold" style={{ color: band ? template.headerText : "#3D3D3D" }}>
        {personalInfo.jobTitle.trim() || "Poste visé"}
      </p>
      {contact && (
        <p className="mt-1.5 text-[11.5px]" style={{ color: band ? template.headerText : "#1A1A1A" }}>
          {contact}
        </p>
      )}
    </>
  );

  return (
    <div ref={ref} className="cv-page bg-white text-[#1A1A1A]">
      {band ? (
        <header className="px-[7.5%] py-7" style={{ backgroundColor: template.primary }}>
          {headerContent}
        </header>
      ) : (
        <header className="px-[7.5%] pt-8">
          {headerContent}
          <div className="mt-3 border-b" style={{ borderColor: template.accent }} />
        </header>
      )}

      <main className="px-[7.5%] pb-10 pt-5">
        <section>
          <SectionTitle color={template.accent}>Profil</SectionTitle>
          <p className="mt-2 text-[11.5px] leading-[1.55]">
            {personalInfo.summary.trim() || "À remplir : 2 ou 3 phrases sur ton expérience réelle et le poste que tu cherches."}
          </p>
        </section>

        <section className="mt-5">
          <SectionTitle color={template.accent}>Expériences</SectionTitle>
          <div className="mt-2 space-y-4">
            {experiences.length > 0 ? (
              experiences.map((exp) => (
                <article key={exp.id}>
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-[12px] leading-snug">
                      <strong className="font-bold">{exp.position.trim() || "Poste"}</strong>
                      {exp.company.trim() && <span> — {exp.company}</span>}
                    </p>
                    {dateRange(exp.startDate, exp.endDate) && (
                      <p className="shrink-0 text-[11px]">{dateRange(exp.startDate, exp.endDate)}</p>
                    )}
                  </div>
                  {descriptionLines(exp.description).length > 0 && (
                    <ul className="mt-1 space-y-0.5">
                      {descriptionLines(exp.description).map((line, index) => (
                        <li key={`${exp.id}-${index}`} className="flex gap-1.5 text-[11.5px] leading-[1.5]">
                          <span aria-hidden="true">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))
            ) : (
              <p className="text-[11.5px] leading-[1.55]">À remplir : un emploi, un stage, un bénévolat ou un projet que tu peux expliquer en entrevue.</p>
            )}
          </div>
        </section>

        <section className="mt-5">
          <SectionTitle color={template.accent}>Formation</SectionTitle>
          <div className="mt-2 space-y-2">
            {education.length > 0 ? (
              education.map((edu) => (
                <div key={edu.id} className="flex items-baseline justify-between gap-4">
                  <p className="text-[12px] leading-snug">
                    <strong className="font-bold">{edu.degree.trim() || "Formation"}</strong>
                    {edu.school.trim() && <span> — {edu.school}</span>}
                  </p>
                  {dateRange(edu.startDate, edu.endDate) && (
                    <p className="shrink-0 text-[11px]">{dateRange(edu.startDate, edu.endDate)}</p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-[11.5px] leading-[1.55]">À remplir : ton école et ton niveau actuel.</p>
            )}
          </div>
        </section>

        <section className="mt-5">
          <SectionTitle color={template.accent}>Compétences</SectionTitle>
          <p className="mt-2 text-[11.5px] leading-[1.55]">
            {data.skills.length > 0 ? `${data.skills.join(", ")}.` : "À remplir : ce que tu sais faire concrètement."}
          </p>
        </section>

        <section className="mt-5">
          <SectionTitle color={template.accent}>Langues</SectionTitle>
          <p className="mt-2 text-[11.5px] leading-[1.55]">
            {data.languages.length > 0 ? `${data.languages.join(", ")}.` : "À remplir : les langues que tu parles."}
          </p>
        </section>

        <section className="mt-5">
          <SectionTitle color={template.accent}>Intérêts</SectionTitle>
          <p className="mt-2 text-[11.5px] leading-[1.55]">
            {data.interests.length > 0 ? `${data.interests.join(", ")}.` : "À remplir : une activité qui te ressemble."}
          </p>
        </section>
      </main>
    </div>
  );
});

CVPreview.displayName = "CVPreview";
