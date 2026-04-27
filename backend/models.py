from pydantic import BaseModel, Field
from typing import List, Optional, Literal
from datetime import datetime

class User(BaseModel):
    username: str = Field(alias="_id")
    password_hash: str
    role: str = "VIEWER"
    created_at: datetime = Field(default_factory=datetime.utcnow)

class Node(BaseModel):
    id: str = Field(alias="_id")
    name: str
    type: str
    lat: float
    lng: float
    capacity: float
    current_load: float
    status: Literal["active", "inactive", "down"]
    risk_level: Literal["low", "medium", "high", "critical"]

class Route(BaseModel):
    id: str = Field(alias="_id")
    from_node: str
    to_node: str
    transport_mode: str
    distance_km: float
    base_transit_time_hrs: float
    cost_per_unit: float
    risk_factor: float

class Shipment(BaseModel):
    id: str = Field(alias="_id")
    origin: str
    destination: str
    current_node: str
    status: Literal["in_transit", "delayed", "blocked", "delivered"]
    priority: Literal["low", "medium", "high", "critical"]
    cargo_type: str
    weight_kg: float
    planned_route: List[str]
    route_taken: List[str]
    estimated_arrival: Optional[datetime] = None
    departure_time: Optional[datetime] = None

class DecisionLog(BaseModel):
    shipment_id: str
    action_type: Literal["MANUAL_REROUTE", "AUTO_REROUTE", "DELAY", "CANCEL"]
    reasoning: str
    performed_by: str # User ID or 'AGENT'
    timestamp: datetime = Field(default_factory=datetime.utcnow)
