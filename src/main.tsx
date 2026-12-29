import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { trackLeadClicks, trackPartialForms } from "./lib/trackClicks";

trackLeadClicks();
trackPartialForms();

createRoot(document.getElementById("root")!).render(<App />);
