import { useEffect, useState, useRef } from 'react';
import { useLiveAPIContext } from '../../contexts/LiveAPIContext';
import { FunctionDeclaration, Type } from '@google/genai';

// Pen detection tool declaration
const holdingPenTool: FunctionDeclaration = {
  name: 'holding_pen',
  description: 'Report whether a pen is visible in the video',
  parameters: {
    type: Type.OBJECT,
    properties: {
      is_holding: {
        type: Type.BOOLEAN,
        description: 'True if pen is visible'
      }
    },
    required: ['is_holding']
  }
};

export function PenDetectionAuto() {
  const { client, setConfig, connected } = useLiveAPIContext();
  const [isHolding, setIsHolding] = useState<boolean | null>(null);
  const [detectionCount, setDetectionCount] = useState(0);
  const configuredRef = useRef(false);

  // Configure pen detection when connected
  useEffect(() => {
    if (connected && !configuredRef.current) {
      console.log('Configuring pen detection...');
      
      // Wait a bit for initial connection to stabilize
      setTimeout(() => {
        setConfig({
          tools: [{ functionDeclarations: [holdingPenTool] }],
          systemInstruction: 'You see a video stream. Every second, call holding_pen with is_holding=true if you see a pen, false otherwise. Only function calls, no text.',
        });
        
        // Send periodic prompts to trigger detection
        const interval = setInterval(() => {
          if (client.session) {
            client.send({ text: 'Check for pen' });
          }
        }, 2000); // Every 2 seconds
        
        return () => clearInterval(interval);
      }, 1000);
      
      configuredRef.current = true;
    }
  }, [connected, client, setConfig]);

  // Listen for tool calls
  useEffect(() => {
    const handleToolCall = (toolCall: any) => {
      console.log('Tool call received:', toolCall);
      
      const functionCalls = toolCall.functionCalls || [];
      for (const call of functionCalls) {
        if (call.name === 'holding_pen') {
          const holding = Boolean(call.args?.is_holding);
          setIsHolding(holding);
          setDetectionCount(prev => prev + 1);
          
          // Log to console
          const emoji = holding ? '✅' : '❌';
          console.log(`${emoji} Pen ${holding ? 'DETECTED' : 'NOT DETECTED'}`);
        }
      }
    };

    client.on('toolcall', handleToolCall);
    return () => {
      client.off('toolcall', handleToolCall);
    };
  }, [client]);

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
        <h3>🎯 Pen Detection</h3>
        <div>Click Connect to start</div>
      </div>
    );
  }

  return (
    <div style={{ 
      padding: '20px', 
      background: isHolding ? '#4CAF50' : (isHolding === false ? '#f44336' : '#ff9800'),
      color: 'white',
      borderRadius: '8px',
      margin: '10px',
      transition: 'background 0.3s ease'
    }}>
      <h3>🎯 Pen Detection Status</h3>
      <div style={{ fontSize: '24px', margin: '10px 0' }}>
        {isHolding === null ? (
          '⏳ Waiting for first detection...'
        ) : isHolding ? (
          '✅ PEN DETECTED'
        ) : (
          '❌ NO PEN'
        )}
      </div>
      <div style={{ fontSize: '14px' }}>
        <div>Detection Count: {detectionCount}</div>
        <div>Status: Connected & Monitoring</div>
      </div>
    </div>
  );
}