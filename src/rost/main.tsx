import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import "./rost.css";
import { Rost } from "./Rost";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Rost />
  </StrictMode>,
);
