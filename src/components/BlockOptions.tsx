import { capital, entryText, grouped, NO_SUBJECT } from "../subjects";
import type { NotebookIndexEntry } from "../types";

/** Blocken i en lista, grupperade efter ämne när något block har ett ämne. */
export function BlockOptions({ index }: { index: NotebookIndexEntry[] }) {
  const groups = grouped(index);
  const options = (entries: NotebookIndexEntry[]) =>
    entries.map((e) => (
      <option key={e.id} value={e.id}>
        {entryText(e)}
      </option>
    ));
  if (!groups.some((g) => g.subject)) return groups.map((g) => options(g.entries));
  return groups.map((g) => (
    <optgroup key={g.subject} label={capital(g.subject) || NO_SUBJECT}>
      {options(g.entries)}
    </optgroup>
  ));
}
