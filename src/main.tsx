import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { StarGame } from "./StarGame";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StarGame />
  </StrictMode>,
);
