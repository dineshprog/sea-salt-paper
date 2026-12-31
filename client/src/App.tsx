import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { GameHub } from './pages/GameHub';
import { Home } from './pages/Home';
import { HostBoard } from './pages/HostBoard';
import { PlayerHand } from './pages/PlayerHand';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<GameHub />} />
          <Route path="/sea-salt-paper" element={<Home />} />
          <Route path="/host" element={<HostBoard />} />
          <Route path="/play/:roomCode" element={<PlayerHand />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
