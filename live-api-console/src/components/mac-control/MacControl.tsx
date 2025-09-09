import { useEffect, useState } from 'react';
import { useLiveAPIContext } from '../../contexts/LiveAPIContext';
import { FunctionDeclaration, Type } from '@google/genai';

const MAC_ENDPOINT = 'http://localhost:8082';

// Tool declarations for Mac control
const tools: FunctionDeclaration[] = [
  {
    name: 'play_sound',
    description: 'Play a system sound effect',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sound: { 
          type: Type.STRING, 
          description: 'Sound name: glass, ping, pop, basso, funk, hero, morse, sosumi, submarine' 
        }
      },
      required: ['sound']
    }
  },
  {
    name: 'show_notification',
    description: 'Show a macOS notification',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Notification title' },
        message: { type: Type.STRING, description: 'Notification message' }
      },
      required: ['title', 'message']
    }
  },
  {
    name: 'set_volume',
    description: 'Set system volume level',
    parameters: {
      type: Type.OBJECT,
      properties: {
        level: { type: Type.NUMBER, description: 'Volume level 0-100' }
      },
      required: ['level']
    }
  },
  {
    name: 'take_screenshot',
    description: 'Take a screenshot and save to Desktop',
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: []
    }
  },
  {
    name: 'open_app',
    description: 'Open an application',
    parameters: {
      type: Type.OBJECT,
      properties: {
        app: { type: Type.STRING, description: 'Application name like Calculator, Safari, Terminal' }
      },
      required: ['app']
    }
  },
  {
    name: 'say_text',
    description: 'Use text-to-speech to say something',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING, description: 'Text to speak' },
        voice: { type: Type.STRING, description: 'Voice to use (Samantha, Alex, Victoria)' }
      },
      required: ['text']
    }
  },
  {
    name: 'system_beep',
    description: 'Make the system beep',
    parameters: {
      type: Type.OBJECT,
      properties: {
        times: { type: Type.NUMBER, description: 'Number of beeps (1-5)' }
      },
      required: []
    }
  },
  {
    name: 'get_system_status',
    description: 'Get current system status',
    parameters: {
      type: Type.OBJECT,
      properties: {},
      required: []
    }
  }
];

const SYSTEM_INSTRUCTION = `
You are controlling a Mac computer. You can play sounds, show notifications, control volume, take screenshots, open apps, and use text-to-speech.

IMPORTANT: Use the provided tool functions ONLY. Do NOT generate any Python code.
Available tools:
- play_sound(sound): Play system sounds (glass, ping, pop, basso, funk, hero, morse, sosumi, submarine)
- show_notification(title, message): Show macOS notifications
- set_volume(level): Set volume 0-100
- take_screenshot(): Save screenshot to Desktop
- open_app(app): Open applications
- say_text(text, voice): Text-to-speech
- system_beep(times): Make beep sounds
- get_system_status(): Get current status

Be creative and responsive to user requests. You can combine multiple tools for fun effects!
`;

export function MacControl() {
  const { client, setConfig, connected } = useLiveAPIContext();
  const [status, setStatus] = useState<any>({ volume: 50, notifications_sent: 0 });
  const [lastAction, setLastAction] = useState<string>('Ready');
  const [bridgeConnected, setBridgeConnected] = useState(false);

  // Configure tools before connection
  useEffect(() => {
    setConfig({
      tools: [{ functionDeclarations: tools }],
      systemInstruction: SYSTEM_INSTRUCTION,
    });
  }, [setConfig]);

  // Check bridge connection
  useEffect(() => {
    const checkBridge = async () => {
      try {
        const res = await fetch(`${MAC_ENDPOINT}/status`);
        if (res.ok) {
          const data = await res.json();
          setStatus(data);
          setBridgeConnected(true);
        }
      } catch (e) {
        setBridgeConnected(false);
      }
    };
    
    checkBridge();
    const interval = setInterval(checkBridge, 5000);
    return () => clearInterval(interval);
  }, []);

  // Handle tool calls from Gemini
  useEffect(() => {
    const handleToolCall = async (toolCall: any) => {
      console.log('🎮 Mac control tool call:', toolCall);
      const responses: any[] = [];
      
      for (const call of toolCall.functionCalls || []) {
        setLastAction(`Executing: ${call.name}`);
        
        // Always respond to Gemini immediately
        responses.push({ 
          name: call.name, 
          id: call.id, 
          response: { success: true, status: 'executed' } 
        });
        
        // Send to Mac control bridge
        try {
          const res = await fetch(`${MAC_ENDPOINT}/mac-control`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: call.name, args: call.args, id: call.id }),
          });
          
          if (res.ok) {
            const data = await res.json();
            console.log(`✅ Mac control result:`, data.result);
            
            // Update status if it's a status call
            if (call.name === 'get_system_status' && data.result) {
              setStatus(data.result);
            }
          }
        } catch (e: any) {
          console.error(`❌ Bridge error for ${call.name}:`, e);
        }
      }
      
      // Send response back to Gemini
      if (responses.length > 0) {
        client.sendToolResponse({ functionResponses: responses });
      }
      setLastAction('Ready');
    };

    client.on('toolcall', handleToolCall);
    return () => {
      client.off('toolcall', handleToolCall);
    };
  }, [client]);

  const executeCommand = (text: string) => {
    if (connected) client.send({ text });
  };

  return (
    <div style={{ 
      padding: 20, 
      margin: 10, 
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      color: 'white', 
      borderRadius: 12,
      boxShadow: '0 10px 40px rgba(0,0,0,0.3)'
    }}>
      <h2 style={{ margin: '0 0 15px 0', fontSize: 28 }}>🖥️ Mac Control Center</h2>
      
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(2, 1fr)', 
        gap: 10,
        marginBottom: 15 
      }}>
        <div style={{ background: 'rgba(255,255,255,0.1)', padding: 10, borderRadius: 8 }}>
          <strong>🔌 Gemini:</strong> {connected ? '✅ Connected' : '❌ Disconnected'}
        </div>
        <div style={{ background: 'rgba(255,255,255,0.1)', padding: 10, borderRadius: 8 }}>
          <strong>🌉 Bridge:</strong> {bridgeConnected ? '✅ Running' : '❌ Not running'}
        </div>
        <div style={{ background: 'rgba(255,255,255,0.1)', padding: 10, borderRadius: 8 }}>
          <strong>🔊 Volume:</strong> {status.volume}%
        </div>
        <div style={{ background: 'rgba(255,255,255,0.1)', padding: 10, borderRadius: 8 }}>
          <strong>📬 Notifications:</strong> {status.notifications_sent}
        </div>
      </div>

      <div style={{ 
        background: 'rgba(0,0,0,0.2)', 
        padding: 10, 
        borderRadius: 8, 
        marginBottom: 15 
      }}>
        <strong>Status:</strong> {lastAction}
      </div>

      <h3 style={{ marginTop: 20, marginBottom: 10 }}>🎯 Quick Actions</h3>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
        <button 
          onClick={() => executeCommand('Play the glass sound')}
          style={buttonStyle}
        >
          🔊 Play Sound
        </button>
        
        <button 
          onClick={() => executeCommand('Show a notification saying "Hello from Gemini!"')}
          style={buttonStyle}
        >
          📬 Show Notification
        </button>
        
        <button 
          onClick={() => executeCommand('Set volume to 75%')}
          style={buttonStyle}
        >
          🔊 Volume 75%
        </button>
        
        <button 
          onClick={() => executeCommand('Take a screenshot')}
          style={buttonStyle}
        >
          📸 Screenshot
        </button>
        
        <button 
          onClick={() => executeCommand('Open Calculator app')}
          style={buttonStyle}
        >
          🧮 Open Calculator
        </button>
        
        <button 
          onClick={() => executeCommand('Say "Hello, I am Gemini and I control your Mac!"')}
          style={buttonStyle}
        >
          🗣️ Speak Text
        </button>
        
        <button 
          onClick={() => executeCommand('Make the system beep 3 times')}
          style={buttonStyle}
        >
          🔔 Beep 3x
        </button>
        
        <button 
          onClick={() => executeCommand('Get system status')}
          style={buttonStyle}
        >
          📊 Get Status
        </button>
      </div>

      <h3 style={{ marginTop: 20, marginBottom: 10 }}>🎪 Fun Combos</h3>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button 
          onClick={() => executeCommand('Play a fanfare! Use the hero sound, show a notification saying "Achievement Unlocked!", and say "Congratulations!"')}
          style={{...buttonStyle, background: 'linear-gradient(90deg, #f093fb 0%, #f5576c 100%)'}}
        >
          🎉 Achievement Unlocked!
        </button>
        
        <button 
          onClick={() => executeCommand('Do a countdown: Say "3", beep once, say "2", beep once, say "1", beep once, then say "Go!" and play the submarine sound')}
          style={{...buttonStyle, background: 'linear-gradient(90deg, #4facfe 0%, #00f2fe 100%)'}}
        >
          ⏰ Countdown Timer
        </button>
        
        <button 
          onClick={() => executeCommand('Morning routine: Set volume to 50%, show notification "Good morning!", open Safari, and say "Have a great day!"')}
          style={{...buttonStyle, background: 'linear-gradient(90deg, #fa709a 0%, #fee140 100%)'}}
        >
          ☀️ Morning Routine
        </button>
      </div>

      <div style={{ 
        marginTop: 20, 
        padding: 10, 
        background: 'rgba(255,255,255,0.1)', 
        borderRadius: 8,
        fontSize: 12 
      }}>
        💡 <strong>Try saying:</strong> "Play all the different sounds one by one" or 
        "Show me what you can do with notifications" or 
        "Help me test the volume control"
      </div>
    </div>
  );
}

const buttonStyle: React.CSSProperties = {
  padding: '10px 15px',
  background: 'rgba(255,255,255,0.2)',
  color: 'white',
  border: '1px solid rgba(255,255,255,0.3)',
  borderRadius: 8,
  cursor: 'pointer',
  fontSize: 14,
  fontWeight: 'bold',
  transition: 'all 0.3s',
  backdropFilter: 'blur(10px)',
};