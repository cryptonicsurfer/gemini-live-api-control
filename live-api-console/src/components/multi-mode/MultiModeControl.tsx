import { useEffect, useState, useRef } from 'react';
import { useLiveAPIContext } from '../../contexts/LiveAPIContext';
import { FunctionDeclaration, Type } from '@google/genai';

// Glasses detection tool
const wearingGlassesTool: FunctionDeclaration = {
  name: 'person_wears_glasses',
  description: 'Report whether a person is wearing glasses',
  parameters: {
    type: Type.OBJECT,
    properties: {
      wearing_glasses: {
        type: Type.BOOLEAN,
        description: 'True if person is wearing glasses'
      }
    },
    required: ['wearing_glasses']
  }
};

// Robot control tools
const robotTools: FunctionDeclaration[] = [
  {
    name: 'get_robot_status',
    description: 'Get current robot state',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'move_robot_arm',
    description: 'Move robot arm to position',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.NUMBER },
        y: { type: Type.NUMBER },
        z: { type: Type.NUMBER }
      },
      required: ['x', 'y', 'z']
    }
  },
  {
    name: 'open_gripper',
    description: 'Open robot gripper',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'close_gripper',
    description: 'Close robot gripper',
    parameters: { type: Type.OBJECT, properties: {} }
  },
  {
    name: 'pick_and_place',
    description: 'Pick object from source and place at target',
    parameters: {
      type: Type.OBJECT,
      properties: {
        source_x: { type: Type.NUMBER },
        source_y: { type: Type.NUMBER },
        source_z: { type: Type.NUMBER },
        target_x: { type: Type.NUMBER },
        target_y: { type: Type.NUMBER },
        target_z: { type: Type.NUMBER }
      },
      required: ['source_x', 'source_y', 'source_z', 'target_x', 'target_y', 'target_z']
    }
  }
];

type Mode = 'glasses' | 'robot' | 'both';

export function MultiModeControl() {
  const { client, setConfig, connected } = useLiveAPIContext();
  const [mode, setMode] = useState<Mode>('both');
  const [isWearingGlasses, setIsWearingGlasses] = useState<boolean | null>(null);
  const [glassesDetectionCount, setGlassesDetectionCount] = useState(0);
  const [pythonConnected, setPythonConnected] = useState(false);
  const [robotState, setRobotState] = useState<any>(null);
  const [taskStatus, setTaskStatus] = useState('Ready');
  const configuredRef = useRef(false);
  
  const ROBOT_ENDPOINT = 'http://localhost:8081';

  // Check Python server connection
  useEffect(() => {
    const checkConnection = async () => {
      try {
        const response = await fetch(`${ROBOT_ENDPOINT}/status`);
        setPythonConnected(response.ok);
      } catch {
        setPythonConnected(false);
      }
    };

    checkConnection();
    const interval = setInterval(checkConnection, 5000);
    return () => clearInterval(interval);
  }, []);

  // Configure based on mode
  useEffect(() => {
    if (connected && !configuredRef.current) {
      configuredRef.current = true;
      
      let tools: FunctionDeclaration[] = [];
      let systemInstruction = '';
      
      switch (mode) {
        case 'glasses':
          tools = [wearingGlassesTool];
          systemInstruction = 'You see a video stream. Every time you analyze the video, call person_wears_glasses with wearing_glasses=true if you see glasses, false otherwise. Only make function calls, no text responses.';
          break;
        case 'robot':
          tools = robotTools;
          systemInstruction = 'You control an ALOHA robot. Available actions: get_robot_status, move_robot_arm, open_gripper, close_gripper, pick_and_place. Use tools to execute commands. Be precise and safe.';
          break;
        case 'both':
          tools = [wearingGlassesTool, ...robotTools];
          systemInstruction = 'You can: 1) Detect glasses in video (use person_wears_glasses), 2) Control ALOHA robot (use robot tools). Execute the appropriate action based on user request.';
          break;
      }
      
      setConfig({
        tools: [{ functionDeclarations: tools }],
        systemInstruction,
      });
    }
  }, [connected, mode, setConfig]);

  // Send periodic prompts for glasses detection (only in glasses or both mode)
  useEffect(() => {
    if (!connected || !client.session || (mode !== 'glasses' && mode !== 'both')) return;
    
    const interval = setInterval(() => {
      if (client.session) {
        client.send({ text: 'Check for glasses' });
      }
    }, 3000);
    
    return () => clearInterval(interval);
  }, [connected, client, mode]);

  // Handle all tool calls
  useEffect(() => {
    const handleToolCall = async (toolCall: any) => {
      const responses: any[] = [];
      
      for (const call of toolCall.functionCalls || []) {
        // Handle glasses detection
        if (call.name === 'person_wears_glasses') {
          const wearingGlasses = Boolean(call.args?.wearing_glasses);
          setIsWearingGlasses(wearingGlasses);
          setGlassesDetectionCount(prev => prev + 1);
          
          console.log(`${wearingGlasses ? '👓' : '👤'} ${wearingGlasses ? 'WEARING GLASSES' : 'NO GLASSES'}`);
          
          if (pythonConnected) {
            try {
              await fetch(`${ROBOT_ENDPOINT}/tool-call`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: call.name, args: call.args, id: call.id }),
              });
            } catch (error) {
              console.error('Error sending to Python:', error);
            }
          }
        }
        // Handle robot commands
        else if (robotTools.some(t => t.name === call.name)) {
          setTaskStatus(`Executing: ${call.name}`);
          try {
            const res = await fetch(`${ROBOT_ENDPOINT}/aloha-tool-call`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: call.name, args: call.args, id: call.id }),
            });
            const data = await res.json();
            if (call.name === 'get_robot_status') setRobotState(data.result);
            responses.push({ name: call.name, id: call.id, response: data.result ?? data });
          } catch (e: any) {
            responses.push({ name: call.name, id: call.id, response: { error: e?.message || 'fetch error' } });
          }
          setTaskStatus('Ready');
        }
      }
      
      if (responses.length) {
        client.sendToolResponse({ functionResponses: responses });
      }
    };

    client.on('toolcall', handleToolCall);
    return () => {
      client.off('toolcall', handleToolCall);
    };
  }, [client, pythonConnected]);

  const executeRobotTask = (text: string) => {
    if (connected) client.send({ text });
  };

  if (!connected) {
    return (
      <div style={{ padding: 20, background: '#374151', color: 'white', borderRadius: 8, margin: 10 }}>
        <h3>🎮 Multi-Mode Control</h3>
        <p>Click Connect to start</p>
      </div>
    );
  }

  return (
    <div style={{ padding: 20, background: '#1f2937', color: 'white', borderRadius: 8, margin: 10 }}>
      <h3>🎮 Multi-Mode Control</h3>
      
      {/* Mode selector */}
      <div style={{ marginBottom: 15 }}>
        <label>Mode: </label>
        <select 
          value={mode} 
          onChange={(e) => {
            setMode(e.target.value as Mode);
            configuredRef.current = false; // Force reconfiguration
          }}
          style={{ 
            padding: '5px 10px', 
            background: '#374151', 
            color: 'white', 
            border: '1px solid #4b5563',
            borderRadius: 4,
            marginLeft: 10
          }}
        >
          <option value="glasses">👓 Glasses Only</option>
          <option value="robot">🤖 Robot Only</option>
          <option value="both">🎮 Both</option>
        </select>
      </div>

      {/* Glasses detection section */}
      {(mode === 'glasses' || mode === 'both') && (
        <div style={{ 
          padding: 10, 
          background: isWearingGlasses ? '#2196F3' : (isWearingGlasses === false ? '#ff9800' : '#9c27b0'),
          borderRadius: 6,
          marginBottom: 10,
          transition: 'background 0.3s ease'
        }}>
          <h4>👓 Glasses Detection</h4>
          <div style={{ fontSize: 20 }}>
            {isWearingGlasses === null ? '⏳ Waiting...' : isWearingGlasses ? '👓 WEARING GLASSES' : '👤 NO GLASSES'}
          </div>
          <div>Detection Count: {glassesDetectionCount}</div>
        </div>
      )}

      {/* Robot control section */}
      {(mode === 'robot' || mode === 'both') && (
        <div style={{ padding: 10, background: '#111827', borderRadius: 6 }}>
          <h4>🤖 Robot Control</h4>
          <div>Status: {taskStatus}</div>
          <div>Endpoint: {ROBOT_ENDPOINT}</div>
          <div style={{ marginTop: 10 }}>
            <button onClick={() => executeRobotTask('Get robot status')} style={{ marginRight: 5 }}>Get Status</button>
            <button onClick={() => executeRobotTask('Move right arm to position x:100, y:50, z:30')} style={{ marginRight: 5 }}>Move Arm</button>
            <button onClick={() => executeRobotTask('Open the gripper')} style={{ marginRight: 5 }}>Open Gripper</button>
            <button onClick={() => executeRobotTask('Pick object at x:10, y:20, z:5 and place at x:50, y:60, z:10')}>Pick & Place</button>
          </div>
          {robotState && (
            <pre style={{ background: '#000', padding: 8, borderRadius: 4, marginTop: 10, fontSize: 12 }}>
              {JSON.stringify(robotState, null, 2)}
            </pre>
          )}
        </div>
      )}

      {/* Connection status */}
      <div style={{ marginTop: 10, fontSize: 12, opacity: 0.8 }}>
        <div>API Connected: {connected ? '✅' : '❌'}</div>
        <div>Python Bridge: {pythonConnected ? '🟢' : '🔴'}</div>
      </div>
    </div>
  );
}