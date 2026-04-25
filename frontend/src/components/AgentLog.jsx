import React, { useRef, useEffect, useState } from 'react';

export default function AgentLog({ logs = [], compact = false, forceExpanded = false }) {
  const logContainerRef = useRef(null);
  const [isCollapsed, setIsCollapsed] = useState(!forceExpanded);
  const [unreadCount, setUnreadCount] = useState(0);
  const prevLogCount = useRef(0);

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (!isCollapsed && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, isCollapsed]);

  // Track new logs — increment unread count while collapsed
  useEffect(() => {
    const newLogs = logs.length - prevLogCount.current;
    if (newLogs > 0 && isCollapsed) {
      setUnreadCount(prev => prev + newLogs);
    }
    prevLogCount.current = logs.length;
  }, [logs.length, isCollapsed]);

  const handleToggle = () => {
    if (isCollapsed) setUnreadCount(0);
    setIsCollapsed(prev => !prev);
  };

  const agentColor = (agent) => {
    if (agent === 'Scout')        return 'text-yellow-400';
    if (agent === 'Mapper')       return 'text-blue-400';
    if (agent === 'Optimizer')    return 'text-purple-400';
    if (agent === 'Communicator') return 'text-green-400';
    if (agent === 'Monitor')      return 'text-cyan-400';
    return '';
  };

  // In compact mode: always show collapsed header only (click handled by parent)
  if (compact) {
    return (
      <div className="agent-terminal-compact">
        <div className="terminal-header-compact">
          <div className="terminal-dots">
            <div className="dot red" />
            <div className="dot yellow" />
            <div className="dot green" />
          </div>
          <span className="terminal-title">Agent Control Logic</span>
          {unreadCount > 0 && (
            <span className="terminal-unread">{unreadCount} new</span>
          )}
        </div>
        {logs.length > 0 && (
          <div className="terminal-preview">
            {logs.slice(-1).map((log, idx) => {
              const timeStr = log.timestamp
                ? new Date(log.timestamp).toLocaleTimeString([], { hour12: false })
                : '';
              return (
                <div key={idx} className="terminal-line">
                  <span className="t-time">[{timeStr}]</span>
                  <span className={`t-agent ${agentColor(log.agent)}`}>&lt;{log.agent}&gt;</span>
                  <span className="t-message">{log.action}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Full/expanded view (for forceExpanded in modal)
  if (forceExpanded) {
    return (
      <div className="agent-terminal-fullview">
        <div className="terminal-body" ref={logContainerRef}>
          {logs.length === 0 ? (
            <span className="cursor-blink">System standing by... No active disruptions.</span>
          ) : (
            logs.map((log, idx) => {
              const timeStr = log.timestamp
                ? new Date(log.timestamp).toLocaleTimeString([], { hour12: false })
                : '';
              return (
                <div key={idx} className="terminal-line slide-in-bottom">
                  <span className="t-time">[{timeStr}]</span>
                  <span className={`t-agent ${agentColor(log.agent)}`}>&lt;{log.agent}&gt;</span>
                  <span className="t-message">{log.action}</span>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // Default collapsible view
  return (
    <div className={`agent-terminal${isCollapsed ? ' collapsed' : ''}`}>
      <div className="terminal-header" onClick={handleToggle} style={{ cursor: 'pointer' }}>
        <div className="dot red" />
        <div className="dot yellow" />
        <div className="dot green" />
        <span className="terminal-title">Agent Control Logic</span>
        {unreadCount > 0 && (
          <span className="terminal-unread">{unreadCount} new</span>
        )}
        <span className="terminal-toggle">{isCollapsed ? '▲' : '▼'}</span>
      </div>

      {!isCollapsed && (
        logs.length === 0 ? (
          <div className="terminal-body empty" ref={logContainerRef}>
            <span className="cursor-blink">System standing by... No active disruptions.</span>
          </div>
        ) : (
          <div className="terminal-body" ref={logContainerRef}>
            {logs.map((log, idx) => {
              const timeStr = log.timestamp
                ? new Date(log.timestamp).toLocaleTimeString([], { hour12: false })
                : '';
              return (
                <div key={idx} className="terminal-line slide-in-bottom">
                  <span className="t-time">[{timeStr}]</span>
                  <span className={`t-agent ${agentColor(log.agent)}`}>&lt;{log.agent}&gt;</span>
                  <span className="t-message">{log.action}</span>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
