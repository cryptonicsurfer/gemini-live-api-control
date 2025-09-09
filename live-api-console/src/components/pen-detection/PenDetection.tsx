import { useEffect } from 'react';
import { useLiveAPIContext } from '../../contexts/LiveAPIContext';
import { usePenDetection } from '../../hooks/use-pen-detection';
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

export function PenDetection() {
  const { client, setConfig } = useLiveAPIContext();
  const { state, handleToolCall } = usePenDetection();

  // Register tool call handler
  useEffect(() => {
    const onToolCall = (toolCall: any) => {
      handleToolCall(toolCall);
    };

    client.on('toolcall', onToolCall);
    return () => {
      client.off('toolcall', onToolCall);
    };
  }, [client, handleToolCall]);

  // Configure the pen detection tool
  useEffect(() => {
    setConfig({
      tools: [{ functionDeclarations: [holdingPenTool] }],
      systemInstruction: 'You see a live video stream. Every time you receive a message, call holding_pen with is_holding=true if you see a pen, is_holding=false otherwise. Only call the function, no text responses.',
    });
  }, [setConfig]);

  return (
    <div style={{ 
      padding: '20px', 
      background: state.isHolding ? '#4CAF50' : '#f44336',
      color: 'white',
      borderRadius: '8px',
      margin: '10px'
    }}>
      <h3>🎯 Pen Detection Status</h3>
      <div style={{ fontSize: '24px', margin: '10px 0' }}>
        {state.isHolding === null ? (
          '⏳ Waiting for detection...'
        ) : state.isHolding ? (
          '✅ PEN DETECTED'
        ) : (
          '❌ NO PEN'
        )}
      </div>
      <div style={{ fontSize: '14px' }}>
        <div>Detection Count: {state.detectionCount}</div>
        <div>Python Bridge: {state.pythonConnected ? '🟢 Connected' : '🔴 Not Connected'}</div>
        {state.lastUpdate && (
          <div>Last Update: {state.lastUpdate.toLocaleTimeString()}</div>
        )}
      </div>
    </div>
  );
}