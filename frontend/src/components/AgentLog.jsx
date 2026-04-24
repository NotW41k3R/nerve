import React, { useRef, useEffect } from 'react';

export default function AgentLog({ logs = [] }) {
  const logContainerRef = useRef(null);

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  if (!logs || logs.length === 0) {
    return (
      <div className="agent-terminal">
        <div className="terminal-header">
          <div className="dot red"></div>
          <div className="dot yellow"></div>
          <div className="dot green"></div>
          <span className="terminal-title">Agent Control Logic</span>
        </div>
        <div className="terminal-body empty" ref={logContainerRef}>
          <span className="cursor-blink">System standing by...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="agent-terminal">
      <div className="terminal-header">
        <div className="dot red"></div>
        <div className="dot yellow"></div>
        <div className="dot green"></div>
        <span className="terminal-title">Agent Control Logic</span>
      </div>
      <div className="terminal-body" ref={logContainerRef}>
        {logs.map((log, idx) => {
          // Parse time if needed
          let timeStr = "";
          if (log.timestamp) {
            const date = new Date(log.timestamp);
            timeStr = date.toLocaleTimeString([], { hour12: false });
          }

          let agentColor = "text-secondary";
          if (log.agent === "Scout") agentColor = "text-yellow-400";
          if (log.agent === "Mapper") agentColor = "text-blue-400";
          if (log.agent === "Optimizer") agentColor = "text-purple-400";
          if (log.agent === "Communicator") agentColor = "text-green-400";

          return (
            <div key={idx} className="terminal-line slide-in-bottom">
              <span className="t-time">[{timeStr}]</span>
              <span className={`t-agent ${agentColor}`}>&lt;{log.agent}&gt;</span>
              <span className="t-message">{log.action}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
