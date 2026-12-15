from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from datetime import datetime
from database import Base

class Tenant(Base):
    __tablename__ = "tenants"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True)

class Material(Base):
    __tablename__ = "materials"
    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"))
    source_name = Column(String)
    original_hash = Column(String, unique=True, index=True)
    content = Column(Text)
    received_at = Column(DateTime, default=datetime.utcnow)

class CaseFile(Base):
    __tablename__ = "case_files"
    id = Column(Integer, primary_key=True, index=True)
    tenant_id = Column(Integer, ForeignKey("tenants.id"))
    material_id = Column(Integer, ForeignKey("materials.id"))
    title = Column(String)
    agent_output = Column(Text)
    status = Column(String, default="PENDING_REVIEW")
    created_at = Column(DateTime, default=datetime.utcnow)

class EditorialDecision(Base):
    __tablename__ = "editorial_decisions"
    id = Column(Integer, primary_key=True, index=True)
    case_file_id = Column(Integer, ForeignKey("case_files.id"))
    user_name = Column(String)
    decision = Column(String)
    comments = Column(Text)
    decided_at = Column(DateTime, default=datetime.utcnow)
