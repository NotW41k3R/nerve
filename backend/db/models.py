from pydantic import BaseModel
from typing import Optional, List

class Location(BaseModel):
    lat: float
    lng: float

class Node(BaseModel):
    id: str
    name: str
    type: str
    location: Location
    capacity: int
    current_load: int
    risk_level: str

class Route(BaseModel):
    from_node: str
    to_node: str
    distance: float
    cost: float
    risk_factor: float

class Shipment(BaseModel):
    shipment_id: str
    origin: str
    destination: str
    current_node: str
    status: str
    priority: str

class Alert(BaseModel):
    node_id: str
    severity: str
    message: str

class User(BaseModel):
    name: str
    role: str
