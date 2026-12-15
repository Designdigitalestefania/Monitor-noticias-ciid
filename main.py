from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
import models, schemas
from database import engine, get_db
from orchestrator import process_new_material

models.Base.metadata.create_all(bind=engine)
app = FastAPI(title="MONITOR CIID 2.0", version="2.0.0")

@app.get("/")
def root():
    return {"status": "Sistema real en línea"}

@app.post("/api/v1/ingest")
def ingest(material: schemas.MaterialIngest, db: Session = Depends(get_db)):
    r = process_new_material(db, material.tenant_id, material.source_name, material.content)
    if "error" in r:
        raise HTTPException(status_code=400, detail=r["error"])
    return r

@app.get("/api/v1/review-queue", response_model=list[schemas.CaseFileResponse])
def queue(tenant_id: int, db: Session = Depends(get_db)):
    return db.query(models.CaseFile).filter(
        models.CaseFile.tenant_id == tenant_id,
        models.CaseFile.status == "PENDING_REVIEW"
    ).all()

@app.post("/api/v1/decide/{case_file_id}")
def decide(case_file_id: int, d: schemas.HumanDecision, db: Session = Depends(get_db)):
    exp = db.query(models.CaseFile).filter(models.CaseFile.id == case_file_id).first()
    if not exp:
        raise HTTPException(404, "Expediente no encontrado")
    if d.decision not in ["APPROVED", "CHANGES_REQUESTED", "REJECTED"]:
        raise HTTPException(400, "Decisión inválida")
    exp.status = d.decision
    db.add(models.EditorialDecision(case_file_id=exp.id, user_name=d.user_name, decision=d.decision, comments=d.comments))
    db.commit()
    return {"status": "success", "decision": d.decision}
