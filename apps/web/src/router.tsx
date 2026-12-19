import { createBrowserRouter } from "react-router";
import { RootLayout } from "./components/layout/RootLayout";
import { AnalyzePage } from "./pages/AnalyzePage";
import { HomePage } from "./pages/HomePage";
import { MatchPage } from "./pages/match/MatchPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PitchCheckPage } from "./pages/pitch-check/PitchCheckPage";
import { PitchPage } from "./pages/PitchPage";
import { RandomKaraokePage } from "./pages/RandomKaraokePage";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      // 例: { path: "detail/:id", element: <DetailPage /> },
      { path: "pitch-check", element: <PitchCheckPage /> },
      { path: "pitch", element: <PitchPage /> },
      { path: "pitch/analyze", element: <AnalyzePage /> },
      { path: "match", element: <MatchPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
  { path: "/karaoke", element: <RandomKaraokePage /> },
]);
