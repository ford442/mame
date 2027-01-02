import { useEffect, useState } from 'react';
import { PLAYER_GAMEPAD_INDEX } from '../controls';

const connectedPlayers = () => {
  const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
  return Object.entries(PLAYER_GAMEPAD_INDEX)
    .filter(([, index]) => gamepads[index])
    .map(([player]) => `Player ${player}`);
};

// MAME only uses gamepads that the browser already reports when the game starts.
const GamepadStatus = () => {
  const [players, setPlayers] = useState(connectedPlayers);

  useEffect(() => {
    const update = () => setPlayers(connectedPlayers());
    window.addEventListener('gamepadconnected', update);
    window.addEventListener('gamepaddisconnected', update);
    return () => {
      window.removeEventListener('gamepadconnected', update);
      window.removeEventListener('gamepaddisconnected', update);
    };
  }, []);

  return (
    <p className="gamepad-status">
      Gamepads ready: {players.join(', ') || 'none'}. Press a button on each gamepad before starting the game.
    </p>
  );
};

export default GamepadStatus;
