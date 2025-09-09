import { useEffect, useState, useRef } from 'react';
import { useLiveAPIContext } from '../../contexts/LiveAPIContext';
import { FunctionDeclaration, Type } from '@google/genai';

// Glasses detection tool declaration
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

export function GlassesDetection() {
  const { client, setConfig, connected } = useLiveAPIContext();
  const [isWearingGlasses, setIsWearingGlasses] = useState<boolean | null>(null);
  const [detectionCount, setDetectionCount] = useState(0);
  const [pythonConnected, setPythonConnected] = useState(false);
  const configuredRef = useRef(false);

  // Check Python server connection
  useEffect(() => {
    const checkConnection = async () => {
      try {
        const response = await fetch('http://localhost:8081/status');
        setPythonConnected(response.ok);
      } catch {
        setPythonConnected(false);
      }
    };

    checkConnection();
    const interval = setInterval(checkConnection, 5000);
    return () => clearInterval(interval);
  }, []);

  // Configure glasses detection when connected
  useEffect(() => {
    if (connected && !configuredRef.current) {
      console.log('Configuring glasses detection...');
      configuredRef.current = true;
      
      // Configure immediately
      setConfig({
        tools: [{ functionDeclarations: [wearingGlassesTool] }],
        systemInstruction: 'You see a video stream with a person. Every time you analyze the video, call person_wears_glasses with wearing_glasses=true if you see glasses on their face, false otherwise. Only make function calls, no text responses.',
      });
    }
  }, [connected, setConfig]);
  
  // Send periodic prompts when connected
  useEffect(() => {
    if (!connected || !client.session) return;
    
    console.log('Starting periodic prompts...');
    
    // Send initial prompt
    client.send({ text: 'Check for glasses now' });
    
    // Send periodic prompts to trigger detection
    const interval = setInterval(() => {
      if (client.session) {
        console.log('Sending check prompt...');
        client.send({ text: 'Are there glasses visible?' });
      }
    }, 3000); // Every 3 seconds
    
    return () => clearInterval(interval);
  }, [connected, client]);

  // Listen for tool calls
  useEffect(() => {
    const handleToolCall = async (toolCall: any) => {
      console.log('Tool call received:', toolCall);
      
      const functionCalls = toolCall.functionCalls || [];
      for (const call of functionCalls) {
        if (call.name === 'person_wears_glasses') {
          const wearingGlasses = Boolean(call.args?.wearing_glasses);
          setIsWearingGlasses(wearingGlasses);
          setDetectionCount(prev => prev + 1);
          
          // Log to console
          const emoji = wearingGlasses ? '👓' : '👤';
          console.log(`${emoji} Person ${wearingGlasses ? 'WEARING GLASSES' : 'NOT WEARING GLASSES'}`);
          
          // Send to Python server if connected
          if (pythonConnected) {
            try {
              await fetch('http://localhost:8081/tool-call', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: call.name,
                  args: call.args,
                  id: call.id,
                }),
              });
            } catch (error) {
              console.error('Error sending to Python:', error);
            }
          }
        }
      }
    };

    client.on('toolcall', handleToolCall);
    return () => {
      client.off('toolcall', handleToolCall);
    };
  }, [client, pythonConnected]);

  if (!connected) {
    return (
      <div style={{ 
        padding: '20px', 
        background: '#666',
        color: 'white',
        borderRadius: '8px',
        margin: '10px',
        textAlign: 'center'
      }}>
        <h3>👓 Glasses Detection</h3>
        <div>Click Connect to start</div>
      </div>
    );
  }

  return (
    <div style={{ 
      padding: '20px', 
      background: isWearingGlasses ? '#2196F3' : (isWearingGlasses === false ? '#ff9800' : '#9c27b0'),
      color: 'white',
      borderRadius: '8px',
      margin: '10px',
      transition: 'background 0.3s ease'
    }}>
      <h3>👓 Glasses Detection Status</h3>
      <div style={{ fontSize: '24px', margin: '10px 0' }}>
        {isWearingGlasses === null ? (
          '⏳ Waiting for first detection...'
        ) : isWearingGlasses ? (
          '👓 WEARING GLASSES'
        ) : (
          '👤 NO GLASSES'
        )}
      </div>
      <div style={{ fontSize: '14px' }}>
        <div>Detection Count: {detectionCount}</div>
        <div>Status: Connected & Monitoring</div>
        <div>Python Bridge: {pythonConnected ? '🟢 Connected' : '🔴 Not Connected'}</div>
      </div>
    </div>
  );
}