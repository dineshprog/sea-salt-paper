import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Home } from './pages/Home';
import { HostBoard } from './pages/HostBoard';
import { PlayerHand } from './pages/PlayerHand';
import { SoloGame } from './pages/SoloGame';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <HashRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/solo" element={<SoloGame />} />
          <Route path="/host" element={<HostBoard />} />
          <Route path="/play/:roomCode" element={<PlayerHand />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </MotionConfig>
  );
}
