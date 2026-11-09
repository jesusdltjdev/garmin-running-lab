import React from "react";
import ReactDOM from "react-dom/client";
// Fuentes autoalojadas (SPEC-06 FR-1.3): funcionan sin conexión
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import { App } from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
