import { useEffect, useRef, useState } from 'react';
import './App.css';
import {
  buildControllerConfig,
  defaultBindings,
  findConflict,
  isBindableKey,
  joystickNumbers,
  keyLabel,
  restoreBindings,
} from './controls';
import GamepadStatus from './components/GamepadStatus';
import GamepadVisualizer from './components/GamepadVisualizer';

interface MAMEModuleType {
  canvas: HTMLCanvasElement | null;
  onRuntimeInitialized?: () => void;
  arguments?: string[];
  preRun?: (() => void)[];
  FS?: {
    mkdirTree: (path: string) => void;
    writeFile: (path: string, data: string) => void;
  };
  print?: (text: string) => void;
  printErr?: (text: string) => void;
}

interface JSMAMEType {
  soft_reset?: () => void;
  hard_reset?: () => void;
}

interface GameProfile {
  id: string;
  title: string;
  driver: string;
  build: {
    outputJs: string;
  };
  ui: {
    aspectRatio: string;
    controls: { label: string; port: string; defaultKey: string }[];
  };
}

declare const GAME_PROFILE: GameProfile;

declare global {
  interface Window {
    Module: MAMEModuleType;
    JSMAME?: JSMAMEType;
  }
}

const CONTROLS = GAME_PROFILE.ui.controls;
const [ASPECT_WIDTH, ASPECT_HEIGHT] = GAME_PROFILE.ui.aspectRatio.split(':').map(Number);

const STORAGE_KEY = `mame-web:controls:${GAME_PROFILE.id}`;

// Storage can be unavailable, for example when the browser blocks site data.
const loadBindings = () => {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    console.warn('Could not load the saved controls', e);
  }
  return restoreBindings(CONTROLS, saved);
};

const saveBindings = (bindings: Record<string, string>) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch (e) {
    console.warn('Could not save the controls', e);
  }
};

const App = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scriptRef = useRef<HTMLScriptElement | null>(null);

  // Game State
  const [gameStarted, setGameStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Config State
  const [bindings, setBindings] = useState(loadBindings);
  const [bindingError, setBindingError] = useState<string | null>(null);
  const [listeningFor, setListeningFor] = useState<string | null>(null);
  const [startFullscreen, setStartFullscreen] = useState(false);
  const [showDebug, setShowDebug] = useState(false);

  // Resize handler for canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!gameStarted || !canvas || !canvas.parentElement) return;

    const container = canvas.parentElement;

    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (canvas && canvas.parentElement) {
        const parent = canvas.parentElement;
        const maxWidth = parent.clientWidth;
        const maxHeight = parent.clientHeight;

        let targetWidth = maxWidth;
        let targetHeight = targetWidth * ASPECT_HEIGHT / ASPECT_WIDTH;

        if (targetHeight > maxHeight) {
          targetHeight = maxHeight;
          targetWidth = targetHeight * ASPECT_WIDTH / ASPECT_HEIGHT;
        }

        // Apply calculated dimensions to style (for display)
        canvas.style.width = `${targetWidth}px`;
        canvas.style.height = `${targetHeight}px`;

        // Match buffer size to display size (1:1 pixel mapping)
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }
    };

    // Initial resize
    resizeCanvas();

    // Watch for size changes on the CONTAINER
    const resizeObserver = new ResizeObserver(() => {
        // Wrap in requestAnimationFrame to avoid "ResizeObserver loop limit exceeded" error
        requestAnimationFrame(() => {
            resizeCanvas();
        });
    });

    if (canvasRef.current && canvasRef.current.parentElement) {
        resizeObserver.observe(canvasRef.current.parentElement);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, [gameStarted]);

  // Load MAME when game starts
  useEffect(() => {
    if (!gameStarted) return;

    if (canvasRef.current) {
      window.Module = {
        canvas: canvasRef.current,
        arguments: [
            GAME_PROFILE.driver,
            '-rompath', '/roms',
            '-ctrlrpath', '/ctrlr',
            '-ctrlr', 'web',
            '-window',
            // The web build has no OpenGL renderer; use SDL's.
            '-video', 'accel',
            '-verbose',
            '-skip_gameinfo',
            '-samplerate', '48000',
            '-audio_latency', '1'
        ],
        preRun: [() => {
          // Runs just before MAME looks for gamepads, so both see the same ones.
          const FS = window.Module.FS;
          if (!FS) throw new Error('This MAME build does not export FS; rebuild it');
          const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
          FS.mkdirTree('/ctrlr');
          FS.writeFile('/ctrlr/web.cfg', buildControllerConfig(bindings, joystickNumbers(gamepads)));
        }],
        print: (text: string) => console.log(text),
        printErr: (text: string) => console.error(text),
        onRuntimeInitialized: () => {
          console.log('MAME Runtime Initialized');
          setIsLoading(false);
          setIsReady(true);
        },
      };

      // Load the MAME JavaScript file
      const script = document.createElement('script');
      script.src = GAME_PROFILE.build.outputJs;
      script.async = true;
      script.onload = () => {
        console.log('MAME script loaded');
      };
      script.onerror = () => {
        setError('Failed to load MAME');
        setIsLoading(false);
      };
      document.body.appendChild(script);
      scriptRef.current = script;

      // Global error handler for runtime crashes
      const originalOnError = window.onerror;
      window.onerror = (message, source, lineno, colno, error) => {
        console.error('MAME Error:', message);
        setError(`Error: ${message}`);
        if (originalOnError) originalOnError(message, source, lineno, colno, error);
        return false;
      };

      return () => {
        // Clean up the Module to prevent issues on hot reloads
        window.Module = { canvas: null };
        if (scriptRef.current && document.body.contains(scriptRef.current)) {
          document.body.removeChild(scriptRef.current);
        }
        window.onerror = originalOnError;
      };
    }
  }, [gameStarted]);

  // Handle Key Binding
  useEffect(() => {
    if (!listeningFor) return;

    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.code === 'Escape') {
        setListeningFor(null);
        setBindingError(null);
        return;
      }
      if (!isBindableKey(e.code)) {
        setBindingError(`${keyLabel(e.code) || 'That key'} cannot be used. Press another key, or Esc to cancel.`);
        return;
      }
      const conflict = findConflict(bindings, listeningFor, e.code);
      if (conflict) {
        const label = CONTROLS.find(c => c.port === conflict)?.label;
        setBindingError(`${keyLabel(e.code)} is already used for ${label}. Press another key, or Esc to cancel.`);
        return;
      }
      const updated = { ...bindings, [listeningFor]: e.code };
      setBindings(updated);
      saveBindings(updated);
      setListeningFor(null);
      setBindingError(null);
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [listeningFor, bindings]);

  // SDL reads the keys itself but leaves some browser defaults, such as Space scrolling the page.
  useEffect(() => {
    if (!isReady) return;

    const keys = new Set(Object.values(bindings));
    const handler = (e: KeyboardEvent) => {
      if (keys.has(e.code)) e.preventDefault();
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isReady, bindings]);

  const handleResetControls = () => {
    const defaults = defaultBindings(CONTROLS);
    setBindings(defaults);
    saveBindings(defaults);
    setListeningFor(null);
    setBindingError(null);
  };

  const handleStartGame = () => {
    if (startFullscreen && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(e => console.error("Fullscreen failed", e));
    }
    setListeningFor(null);
    setGameStarted(true);
  };

  const handleSoftReset = () => {
    if (window.JSMAME && window.JSMAME.soft_reset) {
      window.JSMAME.soft_reset();
    }
  };

  const handleHardReset = () => {
    if (window.JSMAME && window.JSMAME.hard_reset) {
      window.JSMAME.hard_reset();
    }
  };

  return (
    <div className="app">
      {showDebug && <GamepadVisualizer />}
      <header className="app-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h1>MAME Web - {GAME_PROFILE.title}</h1>
            <button
                onClick={() => setShowDebug(!showDebug)}
                style={{ padding: '0.5rem', fontSize: '0.9rem', backgroundColor: '#4b5563' }}
            >
                {showDebug ? 'Close Debugger' : 'Controller Setup'}
            </button>
        </div>
        <div className="controls">
          {isReady && (
            <>
              <button onClick={handleSoftReset}>Soft Reset</button>
              <button onClick={handleHardReset}>Hard Reset</button>
            </>
          )}
        </div>
      </header>
      <main className="app-main">
        {!gameStarted ? (
            <div className="config-container">
                <h2>Game Configuration</h2>
                <div className="key-config">
                    <h3>Controls</h3>
                    <div className="key-grid">
                        {CONTROLS.map(control => (
                            <div key={control.port} className="key-row">
                                <span className="key-label">{control.label}:</span>
                                <button
                                    className={`key-button ${listeningFor === control.port ? 'listening' : ''}`}
                                    onClick={() => {
                                        setListeningFor(control.port);
                                        setBindingError(null);
                                    }}
                                >
                                    {listeningFor === control.port ? 'Press any key...' : keyLabel(bindings[control.port])}
                                </button>
                            </div>
                        ))}
                    </div>
                    {bindingError && <p className="binding-error" role="alert">{bindingError}</p>}
                    <button className="reset-controls" onClick={handleResetControls}>Reset to defaults</button>
                    <GamepadStatus />
                </div>

                <div className="start-options">
                    <label>
                        <input
                            type="checkbox"
                            checked={startFullscreen}
                            onChange={e => setStartFullscreen(e.target.checked)}
                        />
                        Start in Fullscreen
                    </label>
                </div>

                <button className="start-button" onClick={handleStartGame}>Start Game</button>
            </div>
        ) : (
            <>
                {isLoading && <div className="loading">Loading MAME...</div>}
                {error && <div className="error">{error}</div>}
                <div className="canvas-container">
                  <canvas ref={canvasRef} id="canvas" onContextMenu={e => e.preventDefault()} />
                </div>
            </>
        )}
      </main>
      <footer className="app-footer">
        <p>MAME - Multiple Arcade Machine Emulator</p>
      </footer>
    </div>
  );
};

export default App;
