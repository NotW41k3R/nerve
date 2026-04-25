/**
 * MapView.jsx
 * Leaflet map showing supply chain nodes as colored markers,
 * routes as polylines, and disrupted nodes highlighted in red.
 */

import React, { useEffect, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Polyline,
  Popup,
  useMap,
  ZoomControl,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const TILE_URL_DARK = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const TILE_URL_LIGHT = 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
const TILE_ATTR = '&copy; <a href="https://carto.com/">CARTO</a>';

/* Node type -> color mapping */
const NODE_COLORS = {
  factory: '#8b5cf6',
  port: '#3b82f6',
  warehouse: '#10b981',
  distribution_center: '#06b6d4',
  retail_hub: '#f59e0b',
};

const DISRUPTED_COLOR = '#ef4444';
const ROUTE_COLOR = 'rgba(59, 130, 246, 0.25)';
const ROUTE_DISRUPTED_COLOR = 'rgba(239, 68, 68, 0.4)';

/* Auto-fit map to bounds when network loads */
function FitBounds({ nodes }) {
  const map = useMap();
  useEffect(() => {
    if (nodes.length > 0) {
      const bounds = nodes.map((n) => [n.location.lat, n.location.lng]);
      map.fitBounds(bounds, { padding: [60, 60] });
    }
  }, [nodes, map]);
  return null;
}

export default function MapView({ network, alerts, weather, selectedShipment }) {
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [activeTheme, setActiveTheme] = useState(() => localStorage.getItem('nerve_theme') || 'default');
  const disruptedIds = new Set((alerts || []).map((a) => a.node_id));

  useEffect(() => {
    const handleThemeChange = () => setActiveTheme(localStorage.getItem('nerve_theme') || 'default');
    window.addEventListener('theme_changed', handleThemeChange);
    return () => window.removeEventListener('theme_changed', handleThemeChange);
  }, []);

  const isLightMode = activeTheme === 'sakura-pro' || activeTheme === 'orchid-data';
  const currentTileUrl = isLightMode ? TILE_URL_LIGHT : TILE_URL_DARK;

  /* Fetch network data on mount (REST fallback) */
  useEffect(() => {
    fetch('http://localhost:8000/api/network')
      .then((r) => r.json())
      .then((data) => {
        setNodes(data.nodes || []);
        setEdges(data.edges || []);
      })
      .catch((err) => console.error('Failed to load network:', err));
  }, []);

  /* Build a node lookup for drawing edges */
  const nodeMap = {};
  nodes.forEach((n) => { nodeMap[n.id] = n; });

  /* Find weather for a node */
  const getWeather = (nodeId) =>
    (weather || []).find((w) => w.node_id === nodeId);

  /* Build shipment highlights if a shipment is selected */
  const shipmentPolylines = [];
  if (selectedShipment && nodes.length > 0) {
    const planned = selectedShipment.planned_route;
    let currentIdx = planned.indexOf(selectedShipment.current_node);
    if (currentIdx === -1) {
       // fallback if current_node somehow isn't in planned_route
       currentIdx = selectedShipment.route_taken.length - 1;
    }

    // Draw past/current route
    const pastCoords = [];
    for (let i = 0; i <= currentIdx; i++) {
        const n = nodeMap[planned[i]];
        if (n) pastCoords.push([n.location.lat, n.location.lng]);
    }

    // Draw future route
    const futureCoords = [];
    for (let i = currentIdx; i < planned.length; i++) {
        const n = nodeMap[planned[i]];
        if (n) futureCoords.push([n.location.lat, n.location.lng]);
    }
    
    if (pastCoords.length > 1) {
        shipmentPolylines.push(
            <Polyline 
               key="shipment-past" 
               positions={pastCoords} 
               pathOptions={{ color: '#10b981', weight: 4, opacity: 0.9 }} 
            />
        );
    }
    
    // Future route in blue with dashes
    if (futureCoords.length > 1) {
        shipmentPolylines.push(
            <Polyline 
               key="shipment-future" 
               positions={futureCoords} 
               pathOptions={{ color: '#3b82f6', weight: 4, dashArray: '10 10', opacity: 0.9 }} 
            />
        );
    }
  }

  return (
    <MapContainer
      center={[20, 40]}
      zoom={2}
      minZoom={2}
      maxZoom={10}
      zoomControl={false}
      attributionControl={false}
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer url={currentTileUrl} attribution={TILE_ATTR} />
      <ZoomControl position="topright" />
      <FitBounds nodes={nodes} />

      {shipmentPolylines}

      {/* Routes */}
      {edges.map((edge, i) => {
        const fromNode = nodeMap[edge.from];
        const toNode = nodeMap[edge.to];
        if (!fromNode || !toNode) return null;

        const isDisrupted =
          disruptedIds.has(edge.from) || disruptedIds.has(edge.to);

        return (
          <Polyline
            key={`edge-${i}`}
            positions={[
              [fromNode.location.lat, fromNode.location.lng],
              [toNode.location.lat, toNode.location.lng],
            ]}
            pathOptions={{
              color: isDisrupted ? ROUTE_DISRUPTED_COLOR : ROUTE_COLOR,
              weight: isDisrupted ? 2.5 : 1.5,
              dashArray: edge.transport_mode === 'air' ? '8 6' : null,
            }}
          />
        );
      })}

      {/* Nodes */}
      {nodes.map((node) => {
        const isDisrupted = disruptedIds.has(node.id);
        const color = isDisrupted
          ? DISRUPTED_COLOR
          : NODE_COLORS[node.type] || '#64748b';
        const nw = getWeather(node.id);

        return (
          <React.Fragment key={node.id}>
            {/* Pulse ring — only for disrupted nodes */}
            {isDisrupted && (
              <CircleMarker
                center={[node.location.lat, node.location.lng]}
                radius={20}
                interactive={false}
                pathOptions={{
                  fillColor: 'transparent',
                  fillOpacity: 0,
                  color: DISRUPTED_COLOR,
                  weight: 2,
                  className: 'pulse-ring',
                }}
              />
            )}
            <CircleMarker
              center={[node.location.lat, node.location.lng]}
              radius={isDisrupted ? 10 : 7}
              pathOptions={{
                fillColor: color,
                fillOpacity: isDisrupted ? 0.9 : 0.8,
                color: isDisrupted ? DISRUPTED_COLOR : 'rgba(255,255,255,0.15)',
                weight: isDisrupted ? 3 : 1,
              }}
            >
            <Popup>
              <div className="node-popup">
                <h3>{node.id} — {node.name}</h3>
                <div className="popup-type">{node.type.replace('_', ' ')}</div>
                <div className="popup-row">
                  <span>Status</span>
                  <span>{node.status}</span>
                </div>
                <div className="popup-row">
                  <span>Risk</span>
                  <span>{node.risk_level}</span>
                </div>
                <div className="popup-row">
                  <span>Load</span>
                  <span>{node.current_load} / {node.capacity}</span>
                </div>
                <div className="popup-row">
                  <span>Processing</span>
                  <span>{node.processing_time_hrs}h</span>
                </div>
                {nw && (
                  <>
                    <div className="popup-row">
                      <span>Temp</span>
                      <span>{nw.temperature_c.toFixed(1)}°C</span>
                    </div>
                    <div className="popup-row">
                      <span>Wind</span>
                      <span>{nw.wind_speed_kmh.toFixed(0)} km/h</span>
                    </div>
                    <div className="popup-row">
                      <span>Condition</span>
                      <span>{nw.condition}</span>
                    </div>
                  </>
                )}
              </div>
            </Popup>
            </CircleMarker>
          </React.Fragment>
        );
      })}
    </MapContainer>
  );
}
