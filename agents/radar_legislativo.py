import json
from agents.llm_config import model

def ejecutar_agente_legislativo(content: str) -> dict:
    prompt = f"""Eres el Radar Legislativo de MONITOR CIID 2.0. 
Regla: una iniciativa presentada NO es aprobada.
MATERIAL: "{content}"
Devuelve SOLO un JSON válido con: tipo_actividad, estado_real, sujetos (lista), cronologia (lista), alertas_seguimiento (lista)."""
    response = model.generate_content(prompt)
    limpio = response.text.replace("```json", "").replace("```", "").strip()
    return json.loads(limpio)
