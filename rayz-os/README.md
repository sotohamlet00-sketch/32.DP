# Rayz OS

Pipeline de una meta:

    submitGoal -> Planner (tareas pequeñas + dependencias) -> TaskQueue
      -> Router (especialidad x presupuesto / fallos) -> Providers (Claude, Grok, Gemini, DeepSeek, Perplexity, ChatGPT)
      -> Validator (sintaxis, eval, bloque de código) -> ContextMemory -> BackupManager

Failover: cada error se clasifica (quota | rate | auth | server | network). quota = sin tokens: la IA queda
"agotada" 1 h; rate/network/server = cooldown corto; auth = desactivada. La tarea pasa a la siguiente IA
con mejor puntuación en ese dominio. Salidas inválidas también se reasignan.

Módulos extra añadidos por el arquitecto: ContextMemory, StaticAnalyzer, Validator, BackupManager,
TokenBudget (presupuesto local con detección proactiva), Storage (navegador/Node).

Mapa de especialidades: `core/registry.js` (PROFILES.skills, 0..10 por dominio).
