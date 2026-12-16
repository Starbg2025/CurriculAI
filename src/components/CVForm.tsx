import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle,
  Image as ImageIcon,
  Info,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import type { CVData, Education, Experience } from "../types";
import {
  generateCVFromImages,
  generateCVSummary,
  generateExperienceDescription,
  generateFullCVFromPrompt,
} from "../lib/geminiService";
import { hasCvContent, mergeGeneratedWithCurrent } from "../lib/textCleanup";

interface CVFormProps {
  data: CVData;
  onChange: (newData: CVData) => void;
}

type Notice = {
  type: "success" | "error" | "info";
  text: string;
};

type PendingProposal =
  | { kind: "summary"; text: string }
  | { kind: "experience"; id: string; label: string; text: string };

type PendingReplace =
  | { kind: "magic" }
  | { kind: "image"; generated: CVData };

const inputClass =
  "w-full px-4 py-3 bg-[#FAF7F2] border border-[#DDD3C4] rounded-md text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#1F5C4A] focus:ring-2 focus:ring-[#DCE8E1]";
const smallInputClass =
  "w-full px-4 py-2.5 bg-[#FAF7F2] border border-[#DDD3C4] rounded-md text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-[#1F5C4A] focus:ring-2 focus:ring-[#DCE8E1]";
const labelClass = "text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500";

function parseTagText(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function TagListInput({
  value,
  onChange,
  placeholder,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [text, setText] = useState(value.join(", "));
  const lastEmitted = useRef(value.join(", "));

  useEffect(() => {
    const nextJoined = value.join(", ");
    if (nextJoined !== lastEmitted.current) {
      lastEmitted.current = nextJoined;
      setText(nextJoined);
    }
  }, [value]);

  return (
    <input
      type="text"
      className={inputClass}
      placeholder={placeholder}
      value={text}
      onChange={(event) => {
        const raw = event.target.value;
        const parsed = parseTagText(raw);
        setText(raw);
        lastEmitted.current = parsed.join(", ");
        onChange(parsed);
      }}
    />
  );
}

export const CVForm: React.FC<CVFormProps> = ({ data, onChange }) => {
  const [loading, setLoading] = useState<string | null>(null);
  const [magicPrompt, setMagicPrompt] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingProposal, setPendingProposal] = useState<PendingProposal | null>(null);
  const [pendingReplace, setPendingReplace] = useState<PendingReplace | null>(null);
  const proposalRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!pendingProposal) return;
    const scrollToProposal = () => {
      const el = proposalRef.current;
      if (!el) return;
      el.scrollIntoView({ behavior: "auto", block: "center" });
      el.focus({ preventScroll: true });
    };
    const raf = window.requestAnimationFrame(scrollToProposal);
    const timers = [60, 250, 600, 1200, 2000].map((delay) => window.setTimeout(scrollToProposal, delay));
    return () => {
      window.cancelAnimationFrame(raf);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [pendingProposal]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showNotice = (type: Notice["type"], text: string) => {
    setNotice({ type, text });
  };

  const runMagicGeneration = async (prompt: string) => {
    setLoading("magic");
    setNotice(null);
    const generated = await generateFullCVFromPrompt(prompt);
    setLoading(null);

    if (!generated) {
      showNotice("error", "Je n'ai pas réussi à créer le brouillon. Réessaie dans un moment, ou remplis le formulaire à la main.");
      return;
    }

    onChange(mergeGeneratedWithCurrent(generated, data));
    setMagicPrompt("");
    showNotice(
      "success",
      "Brouillon créé à partir de tes notes. Relis chaque ligne avant d'envoyer ton CV : si une phrase ne correspond pas à ton parcours, change-la.",
    );
  };

  const handleMagicGeneration = async () => {
    const prompt = magicPrompt.trim();
    if (prompt.length < 25) {
      showNotice(
        "info",
        "Écris quelques faits réels avant de générer : poste visé, expérience, école, compétences et disponibilité si tu veux l'ajouter.",
      );
      return;
    }

    if (hasCvContent(data)) {
      setPendingReplace({ kind: "magic" });
      showNotice("info", "Ton formulaire contient déjà un CV. Confirme dans la page si tu veux le remplacer par le brouillon des notes.");
      return;
    }

    await runMagicGeneration(prompt);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setLoading("image");
    setNotice(null);

    try {
      const base64Strings = await Promise.all(
        Array.from(files).map(
          (file: File) =>
            new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
              reader.onerror = () => reject(new Error("Lecture du fichier impossible"));
              reader.readAsDataURL(file);
            }),
        ),
      );

      const generated = await generateCVFromImages(base64Strings);
      if (!generated) {
        showNotice("error", "Je n'ai pas réussi à lire cette image. Essaie une capture plus nette, ou remplis le formulaire à la main.");
        return;
      }

      if (hasCvContent(data)) {
        setPendingReplace({ kind: "image", generated });
        showNotice("info", "Ton formulaire contient déjà un CV. Confirme dans la page si tu veux le remplacer par le CV importé.");
        return;
      }

      onChange(mergeGeneratedWithCurrent(generated, data));
      showNotice(
        "success",
        "CV importé depuis l'image. Vérifie surtout les noms, les dates et les coordonnées : une lecture d'image peut faire des erreurs.",
      );
    } catch (err) {
      console.error("Images processing error", err);
      showNotice("error", "L'import a échoué. Réessaie avec une image plus claire, ou continue dans le formulaire.");
    } finally {
      setLoading(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const updatePersonalInfo = (field: keyof typeof data.personalInfo, value: string) => {
    onChange({
      ...data,
      personalInfo: { ...data.personalInfo, [field]: value },
    });
  };

  const handleGenerateSummary = async () => {
    const jobTitle = data.personalInfo.jobTitle.trim();
    if (!jobTitle) {
      showNotice("info", "Ajoute d'abord le poste que tu vises. L'IA a besoin de savoir pour quel emploi tu écris ce résumé.");
      return;
    }

    const facts = [
      data.personalInfo.summary,
      ...data.experiences.map((exp) =>
        [exp.position, exp.company, exp.description].filter(Boolean).join(" — "),
      ),
      data.skills.length ? `Compétences : ${data.skills.join(", ")}` : "",
      data.education.length
        ? `Formation : ${data.education.map((edu) => [edu.degree, edu.school].filter(Boolean).join(", ")).join("; ")}`
        : "",
    ]
      .map((item) => item.trim())
      .filter(Boolean)
      .join("\n");

    if (facts.length < 20) {
      showNotice(
        "info",
        "Écris d'abord 2 ou 3 faits réels dans le résumé, une expérience ou les compétences. L'IA va seulement les formuler, pas inventer ton parcours.",
      );
      return;
    }

    setLoading("summary");
    setNotice(null);
    const summary = await generateCVSummary(jobTitle, facts, data.personalInfo.summary);
    setLoading(null);

    if (!summary) {
      showNotice("error", "L'IA n'a pas produit de résumé utilisable. Garde ton texte actuel ou réessaie avec des faits plus précis.");
      return;
    }

    if (summary === data.personalInfo.summary.trim()) {
      showNotice("info", "Ton résumé est déjà clair. Je n'ai rien changé.");
      return;
    }

    setPendingProposal({ kind: "summary", text: summary });
    showNotice("info", "Voici une proposition de résumé. Compare-la à ton texte, puis choisis si tu l'appliques.");
  };

  const addExperience = () => {
    const newExp: Experience = {
      id: Math.random().toString(36).slice(2, 11),
      company: "",
      position: "",
      startDate: "",
      endDate: "",
      description: "",
    };
    onChange({ ...data, experiences: [...data.experiences, newExp] });
  };

  const updateExperience = (id: string, field: keyof Experience, value: string) => {
    onChange({
      ...data,
      experiences: data.experiences.map((exp) => (exp.id === id ? { ...exp, [field]: value } : exp)),
    });
  };

  const removeExperience = (id: string) => {
    onChange({ ...data, experiences: data.experiences.filter((exp) => exp.id !== id) });
  };

  const handleGenerateExperience = async (exp: Experience) => {
    if (!exp.position.trim() || !exp.company.trim()) {
      showNotice("info", "Ajoute le poste et l'entreprise avant de demander une amélioration.");
      return;
    }

    if (exp.description.trim().length < 12) {
      showNotice(
        "info",
        "Écris d'abord 2 ou 3 tâches que tu faisais vraiment. L'IA va les mettre en phrases propres, sans ajouter de résultats inventés.",
      );
      return;
    }

    setLoading(exp.id);
    setNotice(null);
    const description = await generateExperienceDescription(exp.position, exp.company, exp.description);
    setLoading(null);

    if (!description) {
      showNotice("error", "L'IA n'a pas produit de texte utilisable pour cette expérience. Ton texte actuel est gardé.");
      return;
    }

    if (description === exp.description.trim()) {
      showNotice("info", "Ta description est déjà claire. Je n'ai rien changé.");
      return;
    }

    setPendingProposal({
      kind: "experience",
      id: exp.id,
      label: [exp.position, exp.company].filter(Boolean).join(" — ") || "Expérience",
      text: description,
    });
    showNotice("info", "Voici la version en phrases propres. Choisis si tu l'appliques à cette expérience.");
  };

  const addEducation = () => {
    const newEdu: Education = {
      id: Math.random().toString(36).slice(2, 11),
      school: "",
      degree: "",
      startDate: "",
      endDate: "",
    };
    onChange({ ...data, education: [...data.education, newEdu] });
  };

  const removeEducation = (id: string) => {
    onChange({ ...data, education: data.education.filter((edu) => edu.id !== id) });
  };

  const updateEducation = (id: string, field: keyof Education, value: string) => {
    onChange({
      ...data,
      education: data.education.map((edu) => (edu.id === id ? { ...edu, [field]: value } : edu)),
    });
  };

  const confirmPendingReplace = async () => {
    if (!pendingReplace) return;
    const pending = pendingReplace;
    setPendingReplace(null);
    if (pending.kind === "magic") {
      await runMagicGeneration(magicPrompt.trim());
      return;
    }
    onChange(mergeGeneratedWithCurrent(pending.generated, data));
    showNotice(
      "success",
      "CV importé depuis l'image. Vérifie surtout les noms, les dates et les coordonnées : une lecture d'image peut faire des erreurs.",
    );
  };

  const cancelPendingReplace = () => {
    setPendingReplace(null);
    showNotice("info", "Remplacement annulé. Ton CV actuel n'a pas été touché.");
  };

  const applyPendingProposal = () => {
    if (!pendingProposal) return;
    if (pendingProposal.kind === "summary") {
      updatePersonalInfo("summary", pendingProposal.text);
      showNotice("success", "Résumé appliqué. Relis-le : il doit sonner comme toi, pas comme une publicité.");
    } else {
      updateExperience(pendingProposal.id, "description", pendingProposal.text);
      showNotice("success", "Description appliquée. Vérifie qu'elle dit seulement ce que tu as réellement fait.");
    }
    setPendingProposal(null);
  };

  const dismissPendingProposal = () => {
    setPendingProposal(null);
    showNotice("info", "Proposition écartée. Ton texte actuel n'a pas changé.");
  };

  const renderProposalPanel = () => {
    if (!pendingProposal) return null;
    return (

              <section className="rounded-lg border border-[#1F5C4A] bg-[#FFFDF8] p-5" aria-label="Proposition à relire">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1F5C4A]">
                  {pendingProposal.kind === "summary" ? "Proposition de résumé" : `Proposition — ${pendingProposal.label}`}
                </p>
                <div className="mt-3 whitespace-pre-wrap rounded-md border border-[#DDD3C4] bg-[#FAF7F2] p-4 text-sm leading-relaxed text-[#1F1B16]">
                  {pendingProposal.text}
                </div>
                <p className="mt-3 text-xs leading-relaxed text-[#6B6257]">
                  Rien n'est appliqué tant que tu ne cliques pas. Si une phrase ne correspond pas à ton parcours, garde ton texte.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={applyPendingProposal}
                    className="rounded-md bg-[#1F5C4A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#174A3B]"
                  >
                    Appliquer cette version
                  </button>
                  <button
                    type="button"
                    onClick={dismissPendingProposal}
                    className="rounded-md border border-[#DDD3C4] bg-white px-4 py-2.5 text-sm font-bold text-[#1F1B16] transition hover:border-[#1F5C4A]"
                  >
                    Garder mon texte
                  </button>
                </div>
              </section>
    );
  };

  return (
    <div className="space-y-10 pb-16">
      {notice && (
        <div
          className={`flex gap-3 rounded-md border p-4 text-sm leading-relaxed ${
            notice.type === "success"
              ? "border-[#BFEAD9] bg-[#EAFBF3] text-[#176B52]"
              : notice.type === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-[#DCE8E1] bg-[#EAF0EC] text-[#174A3B]"
          }`}
          role="status"
        >
          {notice.type === "success" ? (
            <CheckCircle className="mt-0.5 h-5 w-5 shrink-0" />
          ) : notice.type === "error" ? (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          ) : (
            <Info className="mt-0.5 h-5 w-5 shrink-0" />
          )}
          <p>{notice.text}</p>
        </div>
      )}

      {pendingReplace && (
        <section className="rounded-md border border-[#1F5C4A] bg-[#FFFDF8] p-5" aria-label="Confirmer le remplacement">
          <p className="text-sm font-bold text-[#1F1B16]">
            {pendingReplace.kind === "magic"
              ? "Remplacer ton CV actuel par le brouillon créé à partir de tes notes ?"
              : "Remplacer ton CV actuel par le CV importé depuis l'image ?"}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[#6B6257]">
            Tes informations actuelles seront remplacées dans le formulaire. Tu pourras relire et corriger chaque ligne ensuite.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={confirmPendingReplace} className="rounded-md bg-[#1F5C4A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#174A3B]">
              Oui, remplacer
            </button>
            <button type="button" onClick={cancelPendingReplace} className="rounded-md border border-[#DDD3C4] bg-white px-4 py-2.5 text-sm font-bold text-[#1F1B16] transition hover:border-[#1F5C4A]">
              Garder mon CV actuel
            </button>
          </div>
        </section>
      )}

      <section id="notes-ia" className="rounded-lg border border-[#DDD3C4] bg-white p-6">
        <div className="mb-4 flex flex-wrap items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-[#1F1B16]">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-[220px] flex-1">
            <h2 className="text-lg font-bold leading-tight text-slate-900">Partir de tes notes</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Colle tes vraies informations. L'IA les range dans le CV, mais elle ne doit pas inventer
              d'employeur, de diplôme ou de chiffre.
            </p>
          </div>
          <div>
            <input
              type="file"
              id="cv-image-input"
              ref={fileInputRef}
              className="hidden"
              accept="image/*"
              multiple
              onChange={handleImageUpload}
              disabled={loading !== null}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading !== null}
              className="flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:border-[#1F5C4A] hover:bg-[#EAF0EC] disabled:opacity-50"
              title="Importer une ou plusieurs images de CV"
            >
              {loading === "image" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
              Importer une image
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <textarea
            id="magic-prompt"
            className="h-36 w-full resize-none rounded-md border border-[#DDD3C4] bg-white p-4 text-sm leading-relaxed text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#1F5C4A] focus:ring-2 focus:ring-[#DCE8E1] sm:h-28"
            placeholder="Ex. : Poste visé : caissier. Expérience : aide au comptoir dans un café, service aux clients et préparation de commandes. École : secondaire 5 en cours. Compétences : caisse, service à la clientèle, travail d'équipe."
            value={magicPrompt}
            onChange={(e) => setMagicPrompt(e.target.value)}
          />
          <button
            type="button"
            onClick={handleMagicGeneration}
            disabled={loading !== null || !magicPrompt.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1F5C4A] px-4 py-3 text-sm font-bold text-white shadow-none transition hover:bg-[#174A3B] active:scale-95 disabled:opacity-50 sm:w-auto sm:self-end sm:py-2.5 sm:text-xs"
          >
            {loading === "magic" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Créer le brouillon
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {[
            {
              label: "Caissier / service",
              text: "Poste visé : caissier ou service à la clientèle. Expérience : [entreprise, dates, tâches réelles]. École : [école et niveau]. Compétences : [tes vraies compétences].",
            },
            {
              label: "Aide au comptoir",
              text: "Poste visé : aide au comptoir. Expérience : [café ou restaurant, dates, tâches réelles]. École : [école et niveau]. Compétences : [service, caisse, préparation, travail d'équipe].",
            },
            {
              label: "Étudiant secondaire 5",
              text: "Poste visé : [emploi cherché]. École : secondaire 5 en cours à [école]. Expériences ou bénévolat : [ce que tu as vraiment fait]. Compétences : [tes vraies compétences].",
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setMagicPrompt(item.text)}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-[#1F5C4A] hover:text-slate-900"
            >
              Modèle : {item.label}
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-xl font-bold text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1F5C4A] text-sm font-bold text-white shadow-sm">1</span>
          Tes coordonnées
        </h2>
        <p className="mb-6 text-sm text-slate-500">Mets seulement les coordonnées que tu veux voir sur le CV envoyé.</p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className={labelClass}>Nom complet</label>
            <input
              type="text"
              className={inputClass}
              placeholder="Ex. : Marie Tremblay"
              value={data.personalInfo.fullName}
              onChange={(e) => updatePersonalInfo("fullName", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Poste visé</label>
            <input
              type="text"
              className={inputClass}
              placeholder="Ex. : Caissier, aide au comptoir"
              value={data.personalInfo.jobTitle}
              onChange={(e) => updatePersonalInfo("jobTitle", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Courriel</label>
            <input
              type="email"
              className={inputClass}
              placeholder="prenom.nom@exemple.com"
              value={data.personalInfo.email}
              onChange={(e) => updatePersonalInfo("email", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Téléphone</label>
            <input
              type="tel"
              className={inputClass}
              placeholder="514-555-0123"
              value={data.personalInfo.phone}
              onChange={(e) => updatePersonalInfo("phone", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Ville</label>
            <input
              type="text"
              className={inputClass}
              placeholder="Montréal, QC"
              value={data.personalInfo.location}
              onChange={(e) => updatePersonalInfo("location", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className={labelClass}>Site web ou portfolio</label>
            <input
              type="text"
              className={inputClass}
              placeholder="Ex. : monprojet.netlify.app"
              value={data.personalInfo.website}
              onChange={(e) => updatePersonalInfo("website", e.target.value)}
            />
          </div>
        </div>

        <div className="mt-6 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className={labelClass}>Résumé</label>
            <button
              type="button"
              onClick={handleGenerateSummary}
              disabled={loading !== null}
              className="flex items-center gap-1.5 rounded-full bg-[#1F5C4A] px-4 py-1.5 text-xs font-bold text-white shadow-none transition hover:bg-[#174A3B] disabled:opacity-50"
            >
              {loading === "summary" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
              Formuler avec l'IA
            </button>
          </div>
          <textarea
            className={`${inputClass} h-32 resize-none leading-relaxed`}
            placeholder="2 ou 3 phrases : ton expérience réelle, tes forces et le type d'emploi que tu cherches."
            value={data.personalInfo.summary}
            onChange={(e) => updatePersonalInfo("summary", e.target.value)}
          />
          <p className="text-xs leading-relaxed text-slate-500">
            L'IA part de ce que tu écris ici et dans tes expériences. Si tu ne donnes pas de fait, elle ne doit pas l'inventer.
          </p>
          {pendingProposal?.kind === "summary" && renderProposalPanel()}
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E5D3B3] text-sm font-bold text-[#3E4E50] shadow-sm">2</span>
            Expériences
          </h2>
          <button
            type="button"
            onClick={addExperience}
            className="flex items-center gap-1 rounded-md bg-[#1F1B16] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1F5C4A]"
          >
            <Plus className="h-4 w-4" /> Ajouter
          </button>
        </div>
        <p className="mb-6 text-sm text-slate-500">
          Emploi, stage, bénévolat ou projet sérieux : mets ce que tu as vraiment fait. Les chiffres seulement si tu les connais.
        </p>

        <div className="space-y-6">
          {data.experiences.map((exp) => (
            <div key={exp.id} className="relative rounded-md border border-[#DDD3C4] bg-[#FDFBF6] p-5 shadow-sm">
              <button
                type="button"
                aria-label="Supprimer cette expérience"
                onClick={() => removeExperience(exp.id)}
                className="absolute -right-2 -top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-[#DDD3C4] bg-white text-red-400 shadow-md transition hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>

              <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className={labelClass}>Poste</label>
                  <input
                    type="text"
                    placeholder="Ex. : Caissier"
                    className={smallInputClass}
                    value={exp.position}
                    onChange={(e) => updateExperience(exp.id, "position", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={labelClass}>Entreprise ou lieu</label>
                  <input
                    type="text"
                    placeholder="Ex. : Marché du quartier"
                    className={smallInputClass}
                    value={exp.company}
                    onChange={(e) => updateExperience(exp.id, "company", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={labelClass}>Début</label>
                  <input
                    type="text"
                    placeholder="Ex. : juin 2024"
                    className={smallInputClass}
                    value={exp.startDate}
                    onChange={(e) => updateExperience(exp.id, "startDate", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={labelClass}>Fin</label>
                  <input
                    type="text"
                    placeholder="Ex. : août 2024 ou Présent"
                    className={smallInputClass}
                    value={exp.endDate}
                    onChange={(e) => updateExperience(exp.id, "endDate", e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className={labelClass}>Ce que tu faisais</label>
                  <button
                    type="button"
                    onClick={() => handleGenerateExperience(exp)}
                    disabled={loading !== null}
                    className="flex items-center gap-1.5 rounded-lg bg-[#EEF4FF] px-3 py-1.5 text-xs font-bold text-[#315F9E] transition hover:bg-[#DCEBFF] disabled:opacity-50"
                  >
                    {loading === exp.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                    Mettre en phrases propres
                  </button>
                </div>
                <textarea
                  className={`${smallInputClass} h-28 resize-none leading-relaxed`}
                  placeholder="Ex. : Accueillir les clients, enregistrer les articles, encaisser les paiements, ranger les produits."
                  value={exp.description}
                  onChange={(e) => updateExperience(exp.id, "description", e.target.value)}
                />
                {pendingProposal?.kind === "experience" && pendingProposal.id === exp.id && renderProposalPanel()}
              </div>
            </div>
          ))}

          {data.experiences.length === 0 && (
            <div className="rounded-md border-2 border-dashed border-[#DDD3C4] py-10 text-center">
              <p className="text-sm text-slate-500">Aucune expérience pour le moment. Ajoute un emploi, un bénévolat ou un projet que tu peux expliquer en entrevue.</p>
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#50B99A] text-sm font-bold text-white shadow-sm">3</span>
            Formation
          </h2>
          <button
            type="button"
            onClick={addEducation}
            className="flex items-center gap-1 rounded-md bg-[#1F1B16] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1F5C4A]"
          >
            <Plus className="h-4 w-4" /> Ajouter
          </button>
        </div>
        <p className="mb-6 text-sm text-slate-500">École, diplôme en cours ou formation terminée. Si c'est en cours, écris-le clairement.</p>

        <div className="space-y-4">
          {data.education.map((edu) => (
            <div key={edu.id} className="relative grid grid-cols-1 gap-4 rounded-md border border-[#DDD3C4] bg-[#FDFBF6] p-5 shadow-sm sm:grid-cols-2">
              <button
                type="button"
                aria-label="Supprimer cette formation"
                onClick={() => removeEducation(edu.id)}
                className="absolute -right-2 -top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-[#DDD3C4] bg-white text-red-500 shadow-md transition hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <div className="space-y-1.5">
                <label className={labelClass}>Diplôme ou niveau</label>
                <input
                  type="text"
                  placeholder="Ex. : Secondaire 5 (en cours)"
                  className={smallInputClass}
                  value={edu.degree}
                  onChange={(e) => updateEducation(edu.id, "degree", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>École</label>
                <input
                  type="text"
                  placeholder="Ex. : École secondaire ..."
                  className={smallInputClass}
                  value={edu.school}
                  onChange={(e) => updateEducation(edu.id, "school", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>Début</label>
                <input
                  type="text"
                  placeholder="Ex. : 2021"
                  className={smallInputClass}
                  value={edu.startDate}
                  onChange={(e) => updateEducation(edu.id, "startDate", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>Fin prévue ou obtenue</label>
                <input
                  type="text"
                  placeholder="Ex. : 2026"
                  className={smallInputClass}
                  value={edu.endDate}
                  onChange={(e) => updateEducation(edu.id, "endDate", e.target.value)}
                />
              </div>
            </div>
          ))}

          {data.education.length === 0 && (
            <div className="rounded-md border-2 border-dashed border-[#DDD3C4] py-8 text-center">
              <p className="text-sm text-slate-500">Aucune formation ajoutée.</p>
            </div>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-2 flex items-center gap-2 text-xl font-bold text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1F1B16] text-sm font-bold text-white shadow-sm">4</span>
          Compétences, langues et intérêts
        </h2>
        <p className="mb-6 text-sm text-slate-500">Sépare chaque élément par une virgule. Les espaces dans « service à la clientèle » restent normaux.</p>

        <div className="space-y-6">
          <div className="space-y-2">
            <label className={labelClass}>Compétences</label>
            <TagListInput
              value={data.skills}
              onChange={(skills) => onChange({ ...data, skills })}
              placeholder="Service à la clientèle, caisse, travail d'équipe"
            />
          </div>
          <div className="space-y-2">
            <label className={labelClass}>Langues</label>
            <TagListInput
              value={data.languages}
              onChange={(languages) => onChange({ ...data, languages })}
              placeholder="Français, anglais fonctionnel"
            />
          </div>
          <div className="space-y-2">
            <label className={labelClass}>Centres d'intérêt (optionnel)</label>
            <TagListInput
              value={data.interests}
              onChange={(interests) => onChange({ ...data, interests })}
              placeholder="Échecs, soccer, bénévolat"
            />
          </div>
        </div>
      </section>
    </div>
  );
};
