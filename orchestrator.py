import hashlib, json
from sqlalchemy.orm import Session
from models import Material, CaseFile
from agents.monitor_editorial import ejecutar_agente_editorial
from agents.radar_legislativo import ejecutar_agente_legislativo

def generate_hash(content: str) -> str:
    return hashlib.sha256(content.encode('utf-8')).hexdigest()

def process_new_material(db: Session, tenant_id: int, source: str, content: str):
    file_hash = generate_hash(content)
    if db.query(Material).filter(Material.original_hash == file_hash).first():
        return {"error": "Material duplicado"}
    material = Material(tenant_id=tenant_id, source_name=source, original_hash=file_hash, content=content)
    db.add(material); db.commit(); db.refresh(material)

    lower = content.lower()
    es_leg = any(w in lower for w in ["ley", "congreso", "diputado", "senador", "decreto", "votación"])
    try:
        if es_leg:
            agente = "Radar Legislativo"
            resultado = ejecutar_agente_legislativo(content)
        else:
            agente = "Monitor Editorial"
            resultado = ejecutar_agente_editorial(content)
    except Exception as e:
        return {"error": f"Fallo IA: {e}"}

    caso = CaseFile(tenant_id=tenant_id, material_id=material.id, title=f"Expediente {agente}",
                    agent_output=json.dumps(resultado, ensure_ascii=False), status="PENDING_REVIEW")
    db.add(caso); db.commit(); db.refresh(caso)
    return {"status": "success", "expediente_id": caso.id, "agente": agente, "resultado_ia": resultado,
            "message": "Esperando revisión humana."}
