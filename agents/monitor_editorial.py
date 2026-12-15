import json
from agents.llm_config import model

def ejecutar_agente_editorial(content: str) -> dict:
    prompt = f"""Eres el Monitor Editorial de MONITOR CIID 2.0. 
Reglas: no inventes datos, separa hechos de opiniones, conserva el sentido original.
MATERIAL: "{content}"
Devuelve SOLO un JSON válido con: resumen_fiel, entidades (lista), afirmaciones_a_verificar (lista), titulares_alternativos (lista), advertencias (lista)."""
    response = model.generate_content(prompt)
    limpio = response.text.replace("```json", "").replace("```", "").strip()
    return json.loads(limpio)
