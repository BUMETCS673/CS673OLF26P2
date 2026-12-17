import { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

// The design system loads first, then the page stylesheets: ws4.css here, and the ones
// pages import themselves (study.css), which arrive through App below. A page rule
// then beats a shared rule of the same specificity, instead of silently losing to it.
import "./styles.css";
import "./ws4.css";
import App from "./App";
import { AuthProvider } from "./auth/AuthContext";

// AuthProvider sits inside the router so route guards and the header can both read the
// current user, and so AuthProvider's own children may use hooks like useNavigate.
const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

ReactDOM.createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
