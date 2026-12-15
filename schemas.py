from pydantic import BaseModel
from datetime import datetime

class MaterialIngest(BaseModel):
    tenant_id: int
    source_name: str
    content: str

class HumanDecision(BaseModel):
    user_name: str
    decision: str
    comments: str = ""

class CaseFileResponse(BaseModel):
    id: int
    title: str
    status: str
    agent_output: str
    created_at: datetime
    class Config:
        from_attributes = True
