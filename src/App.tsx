import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Lobby } from "./components/layout/Lobby";
import { Room } from "./components/game/Room";
import { ScriptTool } from "./components/script-tool/ScriptTool";
import { ReplayViewer } from "./components/replay/ReplayViewer";
import { LegalPage } from "./components/layout/LegalPage";
import { TownsDirectory } from "./components/town/TownsDirectory";
import { TownDetail } from "./components/town/TownDetail";
import { AdminTowns } from "./components/town/AdminTowns";

function App() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}

export default App;
