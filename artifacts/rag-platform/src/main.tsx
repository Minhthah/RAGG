import { createRoot } from "react-dom/client";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import App from "./App";
import "./index.css";

// Setup API auth token getter before mounting the app
setAuthTokenGetter(() => localStorage.getItem("atlas.token"));

createRoot(document.getElementById("root")!).render(<App />);