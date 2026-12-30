import { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Lobby } from "./components/layout/Lobby";
import { Room } from "./components/game/Room";

const ScriptTool = lazy(() =>
  import("./components/script-tool/ScriptTool").then((m) => ({ default: m.ScriptTool })),
);
const ReplayViewer = lazy(() =>
  import("./components/replay/ReplayViewer").then((m) => ({ default: m.ReplayViewer })),
);
const LegalPage = lazy(() =>
  import("./components/layout/LegalPage").then((m) => ({ default: m.LegalPage })),
);
const TownsDirectory = lazy(() =>
  import("./components/town/TownsDirectory").then((m) => ({ default: m.TownsDirectory })),
);
const TownDetail = lazy(() =>
  import("./components/town/TownDetail").then((m) => ({ default: m.TownDetail })),
);
const AdminTowns = lazy(() =>
  import("./components/town/AdminTowns").then((m) => ({ default: m.AdminTowns })),
);

const RouteFallback = () => (
  <div className="flex h-screen items-center justify-center bg-black text-sm text-zinc-400">
    載入中...
  </div>
);

function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Lobby />} />
          <Route path="/room/:id" element={<Room />} />
          <Route path="/script-tool" element={<ScriptTool />} />
          <Route path="/replay/:id" element={<ReplayViewer />} />
          <Route path="/towns" element={<TownsDirectory />} />
          <Route path="/town/:townId" element={<TownDetail />} />
          <Route path="/admin" element={<AdminTowns />} />
          <Route path="/privacy" element={<LegalPage defaultTab="privacy" />} />
          <Route path="/terms" element={<LegalPage defaultTab="terms" />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
