import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
// Schriften selbst ausliefern statt von Google Fonts: sonst ginge bei jedem
// Seitenaufruf die IP-Adresse an Google (DSGVO; LG München I, 3 O 17493/20).
// Variable Fonts mit allen Zeichensätzen, der Browser lädt per unicode-range nur die nötigen.
import "./design/fonts.css";
import "./styles/tokens.css";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
