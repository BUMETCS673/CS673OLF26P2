import type { ReactElement } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import ProtectedRoute, { GuestOnlyRoute } from "./auth/ProtectedRoute";
import Header from "./components/Header";
import SuggestionsNotice from "./components/SuggestionsNotice";
import ConsentPage from "./pages/ConsentPage";
import DeckDetailPage from "./pages/DeckDetailPage";
import DeckListPage from "./pages/DeckListPage";
import GeneratePage from "./pages/GeneratePage";
import LoginPage from "./pages/LoginPage";
import ProblemCardsReviewPage from "./pages/ProblemCardsReviewPage";
import SignupPage from "./pages/SignupPage";
import StudyPage from "./pages/StudyPage";
import TokensPage from "./pages/TokensPage";
import TutorPage from "./pages/TutorPage";
import { SuggestionsProvider } from "./suggestions/SuggestionsContext";

const GUEST_ROUTES: [string, ReactElement][] = [
  ["/login", <LoginPage />],
  ["/signup", <SignupPage />],
];

const SIGNED_IN_ROUTES: [string, ReactElement][] = [
  ["/decks", <DeckListPage />],
  ["/decks/:id", <DeckDetailPage />],
  ["/decks/:id/study", <StudyPage />],
  ["/decks/:id/generate", <GeneratePage />],
  ["/decks/:id/problem-cards", <ProblemCardsReviewPage />],
  ["/decks/:id/tutor", <TutorPage />],
  ["/settings/tokens", <TokensPage />],
  // An MCP client's OAuth sign-in lands here, after login if needed
  ["/oauth/consent/:requestId", <ConsentPage />],
];

export default function App() {
  return (
    <SuggestionsProvider>
      <Header />
      <SuggestionsNotice />
      <Routes>
        <Route path="/" element={<Navigate to="/decks" replace />} />
        {GUEST_ROUTES.map(([path, page]) => (
          <Route key={path} path={path} element={<GuestOnlyRoute>{page}</GuestOnlyRoute>} />
        ))}
        {SIGNED_IN_ROUTES.map(([path, page]) => (
          <Route key={path} path={path} element={<ProtectedRoute>{page}</ProtectedRoute>} />
        ))}
        {/* Anything else goes home, which then decides login or decks */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SuggestionsProvider>
  );
}
