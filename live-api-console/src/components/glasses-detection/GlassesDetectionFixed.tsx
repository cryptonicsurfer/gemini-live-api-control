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

export function GlassesDetectionFixed() {
  const { client, setConfig, connected } = useLiveAPIContext();
  const [isWearingGlasses, setIsWearingGlasses] = useState<boolean | null>(null);
  const [detectionCount, setDetectionCount] = useState(0);
  const configuredRef = useRef(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Configure BEFORE connection
  useEffect(() => {
    console.log('Setting up glasses detection configuration...');
    
    // Set config immediately, before connection
    setConfig({
      tools: [{ functionDeclarations: [wearingGlassesTool] }],
      systemInstruction: 'You are analyzing a LIVE VIDEO STREAM that you CAN SEE. You have visual input from the webcam. Look at the video and call person_wears_glasses function with wearing_glasses=true if you see glasses, false if not. You MUST call the function based on what you SEE in the video. Do not say you cannot see - you have video input.',
    });
  }, []); // Run once on mount

  // Send prompts after connection
  useEffect(() => {
    if (!connected || !client.session) {
      console.log('Not connected yet...');
      return;
    }
    
    console.log('Connected! Starting detection prompts...');
    
    // Clear any existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    
    // Send initial prompt with clear instructions
    setTimeout(() => {
      client.send({ 
        text: 'You are receiving video input. Look at the person in the video stream and call person_wears_glasses function to report if they are wearing glasses.' 
      });
    }, 2000);
    
    // Send periodic prompts - REDUCED FREQUENCY
    intervalRef.current = setInterval(() => {
      if (client.session) {
        console.log('Sending detection prompt...');
        client.send({ 
          text: 'Check the video stream now and call person_wears_glasses function' 
        });
      }
    }, 10000); // Every 10 seconds - reduced to avoid overwhelming
    
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [connected, client]);

  // Listen for tool calls
  useEffect(() => {
    const handleToolCall = async (toolCall: any) => {
      console.log('🎯 Tool call received:', toolCall);
      
      const functionCalls = toolCall.functionCalls || [];
      const responses: any[] = [];
      
      for (const call of functionCalls) {
        if (call.name === 'person_wears_glasses') {
          const wearingGlasses = Boolean(call.args?.wearing_glasses);
          setIsWearingGlasses(wearingGlasses);
          setDetectionCount(prev => prev + 1);
          
          const emoji = wearingGlasses ? '👓' : '👤';
          console.log(`${emoji} Detection #${detectionCount + 1}: ${wearingGlasses ? 'WEARING GLASSES' : 'NO GLASSES'}`);
          
          // Add response for this function call
          responses.push({
            name: call.name,
            id: call.id,
            response: { result: 'ok' }
          });
          
          // Send to Python server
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
            console.error('Python server not available');
          }
        }
      }
      
      // IMPORTANT: Send tool response back to the model
      if (responses.length > 0) {
        console.log('Sending tool response...', responses);
        client.sendToolResponse({ functionResponses: responses });
      }
    };

    client.on('toolcall', handleToolCall);
    return () => {
      client.off('toolcall', handleToolCall);
    };
  }, [client, detectionCount]);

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
        <h3>👓 Glasses Detection (Fixed)</h3>
        <div>Configuration set. Click Connect to start detecting.</div>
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
          '⏳ Waiting for detection...'
        ) : isWearingGlasses ? (
          '👓 WEARING GLASSES'
        ) : (
          '👤 NO GLASSES'
        )}
      </div>
      <div style={{ fontSize: '14px' }}>
        <div>Detection Count: {detectionCount}</div>
        <div>Status: 🟢 Connected & Monitoring</div>
      </div>
      <div style={{ marginTop: '10px', padding: '10px', background: 'rgba(0,0,0,0.3)', borderRadius: '5px', fontSize: '12px' }}>
        <div>💡 Tip: The model is analyzing your video stream.</div>
        <div>If not detecting, try:</div>
        <div>• Better lighting</div>
        <div>• Face the camera directly</div>
        <div>• Move glasses into clear view</div>
      </div>
    </div>
  );
}