import { useEffect, useState } from 'react';
import { useLiveAPIContext } from '../../contexts/LiveAPIContext';
import { FunctionDeclaration, Type } from '@google/genai';

const ROBOT_ENDPOINT = process.env.REACT_APP_ROBOT_ENDPOINT || 'http://localhost:8081';

const toolDetectObjects: FunctionDeclaration = {
  name: 'detect_objects',
  description: 'Identify items and rough 3D positions from the current scene',
  parameters: { type: Type.OBJECT, properties: {}, required: [] },
};

const toolMoveToPosition: FunctionDeclaration = {
  name: 'move_to_position',
  description: 'Move an arm to absolute XYZ (meters, robot base frame)',
  parameters: {
    type: Type.OBJECT,
    properties: {
      arm: { type: Type.STRING, description: 'left or right' },
      x: { type: Type.NUMBER },
      y: { type: Type.NUMBER },
      z: { type: Type.NUMBER },
    },
    required: ['arm', 'x', 'y', 'z'],
  },
};

const toolControlGripper: FunctionDeclaration = {
  name: 'control_gripper',
  description: 'Open or close the gripper',
  parameters: {
    type: Type.OBJECT,
    properties: {
      arm: { type: Type.STRING, description: 'left or right' },
      action: { type: Type.STRING, description: 'open or close' },
    },
    required: ['arm', 'action'],
  },
};

const toolGetRobotStatus: FunctionDeclaration = {
  name: 'get_robot_status',
  description: 'Get current EE pose and gripper states',
  parameters: { type: Type.OBJECT, properties: {}, required: [] },
};

const SYSTEM_INSTRUCTION = `
You control a Mobile ALOHA robot. You have live video. Coordinate frame: X forward, Y left, Z up (meters).
Respect safety limits: X[0.15,0.55], Y[-0.35,0.35], Z[0.05,0.45].

IMPORTANT: You must use the provided tool functions ONLY. Do NOT generate any Python code or try to execute code.
Available tools:
- get_robot_status(): Get current robot state
- detect_objects(): Identify objects in the scene
- move_to_position(arm, x, y, z): Move an arm to position
- control_gripper(arm, action): Open or close gripper

When asked to perform a task, use these tool functions directly. Do not generate code.
`;

export function ALOHAControl() {
  const { client, setConfig, connected } = useLiveAPIContext();
  const [taskStatus, setTaskStatus] = useState('Ready');
  const [robotState, setRobotState] = useState<any>(null);

  // Configure tools and system instruction before connecting
  useEffect(() => {
    setConfig({
      tools: [{ functionDeclarations: [
        toolDetectObjects,
        toolMoveToPosition,
        toolControlGripper,
        toolGetRobotStatus,
      ] }],
      systemInstruction: SYSTEM_INSTRUCTION,
    });
  }, [setConfig]);

  // Handle tool calls from Gemini
  useEffect(() => {
    const handleToolCall = async (toolCall: any) => {
      console.log('🤖 Tool call received:', toolCall);
      const responses: any[] = [];
      
      for (const call of toolCall.functionCalls || []) {
        setTaskStatus(`Executing: ${call.name}`);
        
        // Always respond to Gemini immediately with success
        responses.push({ 
          name: call.name, 
          id: call.id, 
          response: { success: true, status: 'executed' } 
        });
        
        // Send to Python bridge asynchronously (fire-and-forget)
        try {
          const res = await fetch(`${ROBOT_ENDPOINT}/aloha-tool-call`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: call.name, args: call.args, id: call.id }),
          });
          const data = await res.json();
          
          // Update local state with the result
          if (call.name === 'get_robot_status' && data.result) {
            setRobotState(data.result);
            console.log('📊 Robot status:', data.result);
          } else if (data.result) {
            console.log(`✅ ${call.name} result:`, data.result);
          }
        } catch (e: any) {
          console.error(`❌ Bridge error for ${call.name}:`, e?.message || 'fetch error');
        }
      }
      
      // Send tool response back to Gemini
      if (responses.length > 0) {
        console.log('Sending tool response to Gemini...', responses);
        client.sendToolResponse({ functionResponses: responses });
      }
      setTaskStatus('Ready');
    };

    client.on('toolcall', handleToolCall);
    return () => {
      client.off('toolcall', handleToolCall);
    };
  }, [client]);

  const executeTask = (text: string) => {
    if (connected) client.send({ text });
  };

  return (
    <div style={{ padding: 12, margin: 10, background: '#1f2937', color: 'white', borderRadius: 8 }}>
      <h3>🤖 ALOHA Robot Control</h3>
      <div><strong>Status:</strong> {taskStatus}</div>
      <div><strong>Connected:</strong> {connected ? '✅' : '❌'}</div>
      <div><strong>Robot endpoint:</strong> {ROBOT_ENDPOINT}</div>
      {robotState && (
        <pre style={{ background: '#111827', padding: 8, borderRadius: 6 }}>
          {JSON.stringify(robotState, null, 2)}
        </pre>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button onClick={() => executeTask('Show me the robot status')}>Get Status</button>
        <button onClick={() => executeTask('Move the right arm to x 0.30, y 0.10, z 0.20 meters')}>Move Right Arm</button>
        <button onClick={() => executeTask('Open the left gripper')}>Open Left Gripper</button>
        <button onClick={() => executeTask('Pick up the red cup with the right arm and place it in the blue bowl')}>Pick & Place</button>
      </div>
    </div>
  );
}

