/**
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { useRef, useState } from "react";
import "./App.scss";
import { LiveAPIProvider } from "./contexts/LiveAPIContext";
import SidePanel from "./components/side-panel/SidePanel";
import { Altair } from "./components/altair/Altair";
import ControlTray from "./components/control-tray/ControlTray";
import { GlassesDetectionFixed } from "./components/glasses-detection/GlassesDetectionFixed";
import { ALOHAControl } from "./components/aloha-control/ALOHAControl";
import { MacControl } from "./components/mac-control/MacControl";
import { ModeSelector } from "./components/mode-selector/ModeSelector";
import cn from "classnames";
import { LiveClientOptions } from "./types";

const API_KEY = process.env.REACT_APP_GEMINI_API_KEY as string;
if (typeof API_KEY !== "string") {
  throw new Error("set REACT_APP_GEMINI_API_KEY in .env");
}

const apiOptions: LiveClientOptions = {
  apiKey: API_KEY,
};

function App() {
  // this video reference is used for displaying the active stream, whether that is the webcam or screen capture
  // feel free to style as you see fit
  const videoRef = useRef<HTMLVideoElement>(null);
  // either the screen capture, the video or null, if null we hide it
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const [selectedMode, setSelectedMode] = useState<'glasses' | 'robot' | 'mac' | null>(null);

  // Show mode selector if no mode is selected
  if (!selectedMode) {
    return (
      <div className="App">
        <ModeSelector onSelectMode={setSelectedMode} />
      </div>
    );
  }

  return (
    <div className="App">
      <LiveAPIProvider options={apiOptions}>
        <div className="streaming-console">
          <SidePanel />
          <main>
            <div className="main-app-area">
              {/* Show component based on selected mode */}
              {selectedMode === 'glasses' && <GlassesDetectionFixed />}
              {selectedMode === 'robot' && <ALOHAControl />}
              {selectedMode === 'mac' && <MacControl />}
              
              {/* Back button to switch mode */}
              <button
                onClick={() => setSelectedMode(null)}
                style={{
                  position: 'absolute',
                  top: 10,
                  right: 10,
                  padding: '8px 16px',
                  background: '#374151',
                  color: 'white',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontSize: 14
                }}
              >
                ← Switch Mode
              </button>
              
              <video
                className={cn("stream", {
                  hidden: !videoRef.current || !videoStream,
                })}
                ref={videoRef}
                autoPlay
                playsInline
              />
            </div>

            <ControlTray
              videoRef={videoRef}
              supportsVideo={true}
              onVideoStreamChange={setVideoStream}
              enableEditingSettings={true}
            >
              {/* put your own buttons here */}
            </ControlTray>
          </main>
        </div>
      </LiveAPIProvider>
    </div>
  );
}

export default App;
