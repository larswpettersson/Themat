import { useEffect, useState } from "react";
import { onSaveState } from "./kv";

export function useSaveError(): boolean {
  const [error, setError] = useState(false);
  useEffect(() => onSaveState((s) => setError(s.kind === "error")), []);
  return error;
}
