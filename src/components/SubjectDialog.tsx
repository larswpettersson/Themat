import { useEffect, useState } from "react";
import { useStore } from "../store";
import { capital, labelOf, lastSubject, subjectChoices, subjectKey } from "../subjects";
import { MORE } from "./toolHelp";

/** Ämne och rubrik: när man börjar på ett nytt block, eller på blocket som är öppet. */
export function SubjectDialog() {
  const open = useStore((s) => s.subjectOpen);
  return open ? <SubjectForm key={open} isNew={open === "new"} /> : null;
}

function SubjectForm({ isNew }: { isNew: boolean }) {
  const { index, notebook: nb, setSubjectOpen, createNotebook, labelNotebook } = useStore.getState();
  const [start] = useState(() => (isNew || !nb ? { subject: lastSubject(index), name: "" } : labelOf(nb.title, nb.drive)));
  const [choices] = useState(() => subjectChoices(index, start.subject));
  const [subject, setSubject] = useState(start.subject);
  /** Texten i Eget ämne, eller null när fältet inte visas. */
  const [own, setOwn] = useState<string | null>(null);
  const [name, setName] = useState(start.name);
  const close = () => setSubjectOpen(null);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setSubjectOpen(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [setSubjectOpen]);

  const title = isNew ? MORE.newNotebook.label : MORE.label.label;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <form
        className="modal subject"
        onSubmit={(e) => {
          e.preventDefault();
          (isNew ? createNotebook : labelNotebook)(own ?? subject, name);
          close();
        }}
      >
        <h2>{title}</h2>
        <div className="subjects" role="group" aria-label="Ämne">
          {choices.map((s) => {
            const on = own === null && subjectKey(s) === subjectKey(subject);
            return (
              <button
                key={s}
                type="button"
                className={on ? "active" : ""}
                aria-pressed={on}
                onClick={() => {
                  setSubject(on ? "" : s);
                  setOwn(null);
                }}
              >
                {capital(s)}
              </button>
            );
          })}
          <button type="button" className={own !== null ? "active" : ""} aria-pressed={own !== null} onClick={() => setOwn(own === null ? "" : null)}>
            Eget ämne
          </button>
        </div>
        {own !== null && (
          <label>
            Namn på ämnet
            <input autoFocus value={own} maxLength={30} onChange={(e) => setOwn(e.target.value)} />
          </label>
        )}
        <label>
          Rubrik
          <input value={name} maxLength={80} placeholder="Till exempel Ekvationer" onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="modal-actions">
          <button type="button" onClick={close}>
            Avbryt
          </button>
          <span className="spacer" />
          {isNew && (
            <button
              type="button"
              onClick={() => {
                createNotebook();
                close();
              }}
            >
              Hoppa över
            </button>
          )}
          <button type="submit" className="primary">
            {isNew ? "Börja" : "Klar"}
          </button>
        </div>
      </form>
    </div>
  );
}
