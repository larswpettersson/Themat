import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/caveat/400.css";
import "./index.css";
import App from "./App";

// Efter en ny publicering finns de gamla JS-delarna inte kvar på servern.
// En flik som laddades innan dess hämtar då en fil som saknas: ladda om
// sidan en gång så att den nya versionen används.
window.addEventListener("vite:preloadError", (e) => {
  const key = "themat.reloadedAt";
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - last < 10_000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return; // utan sessionStorage (artefakten) finns ingen spärr mot omladdningsloop
  }
  e.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
