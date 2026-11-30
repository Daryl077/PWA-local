# MODELOS.md - Modelos, herramientas y flujo de trabajo

El catálogo de modelos gratuitos cambia sin aviso. Revisa este archivo cuando algo deje de funcionar. Este archivo es para las personas, no para el agente.

## Roles de los modelos
| Tarea | Modelo | Nota |
| --- | --- | --- |
| Planificar, escribir pruebas y revisar | Nemotron 3 Ultra (Free) | Verificado: fuerte en código y agentes. Úsalo en modo Plan |
| Implementar tareas pequeñas | DeepSeek V4.1 Flash (Free) | Verificado: buen rendimiento en código |
| Respaldo si se acaba la cuota | GLM-5.3-Flash, MiMo-v2.6-Flash, Flint 40B | No verificados. Prueba antes de confiar |
| Mirar bocetos o capturas | Nemotron 3.5 Super VL | Suposición por el nombre: acepta imágenes |
| No usar para programar | Nemotron 3.5 Content Safety, LFM2.5-2.6B | Moderación y modelo muy pequeño |

Regla: quien revisa debe ser de otra familia que quien implementó. Si los modelos son de la otra persona, aplica igual: cada quien revisa el PR del otro con un modelo distinto al que escribió el código.

## Trabajo en equipo
- **Integrador:** una persona (acordada entre las dos) hace los merges, actualiza `MEMORY.md` y `docs/TAREAS.md`, agrega las versiones del esquema de Dexie y las dependencias nuevas.
- **Ramas:** una por tarea (`feat/T-0XX-nombre` o `feat/agent-N-nombre`), un PR por tarea, merge solo con CI en verde.
- **Contratos:** un cambio de `docs/CONTRATOS.md` se acuerda entre las dos personas y va en un PR aparte.
- **Varios agentes en tu misma computadora:** usa `git worktree` en `.worktrees/agent-N` para que cada agente tenga su propia carpeta de trabajo aislada.
- **Antes de empezar una tarea:** `git pull` o parte desde el commit de Ola 0 (`T-016`) para tener los contratos y Dexie v2 al día.
- **Los cupos se suman:** cada persona y herramienta usa su propia cuota. Eso acelera, siempre que las tareas sean independientes.

## Flujo multi-agente en paralelo (7 carriles y relevo)

Los 7 carriles tienen propiedad de archivos **estrictamente disjunta** para poder ejecutarse en simultáneo sin conflictos de merge. Ordenados de **mayor a menor duración/complejidad** (para que asignes las tareas más largas al agente o modelo con mayor límite diario):

| Prioridad de cuota | Carril | Tarea | Worktree y rama | Propiedad exclusiva (única ruta editable) | Complejidad estimada |
| --- | --- | --- | --- | --- | --- |
| 1 (Más larga) | Agente 1 | `T-017` Inventario completo | `.worktrees/agent-1` (`feat/agent-1-inventory`) | `src/features/inventory/**` | Alta (unificar 2 servicios + Product CRUD + Alertas + Tabs) |
| 2 (Larga) | Agente 3 | `T-019` Ventas / POS real | `.worktrees/agent-3` (`feat/agent-3-sales`) | `src/features/sales/**` | Alta (PEPS, idempotencia, transacción atómica, POS 2 cols) |
| 3 (Larga) | Agente 7 | `T-023` Compras y Crédito | `.worktrees/agent-7` (`feat/agent-7-purchases`) | `src/features/purchases/**` | Alta (proveedores, recepción lotes, créditos y abonos) |
| 4 (Media-Alta) | Agente 5 | `T-021` Respaldo + Sistema | `.worktrees/agent-5` (`feat/agent-5-backup`) | `src/features/backup/**`, `src/features/system/index.ts` | Media-Alta (Zod JSON, Web Share, import atómico, 24h) |
| 5 (Media) | Agente 6 | `T-022` Reportes del Dueño | `.worktrees/agent-6` (`feat/agent-6-reports`) | `src/features/reports/**` | Media (3 reportes de agregación + UI + guardias) |
| 6 (Media) | Agente 2 | `T-018` Caja por turno real | `.worktrees/agent-2` (`feat/agent-2-cash`) | `src/features/cash/**` | Media (sesiones, gastos, resumen, arqueo obligatorio) |
| 7 (Más corta) | Agente 4 | `T-020` Vendedores UI | `.worktrees/agent-4` (`feat/agent-4-sellers`) | `src/features/auth/ui/SellersScreen*`, `src/features/auth/index.ts` | Baja-Media (1 pantalla + test sobre `AuthService` ya hecho) |

### Reglas de relevo si un agente agota su límite diario
1. **Worktree fijo:** el agente de reemplazo abre **la misma carpeta `.worktrees/agent-N` y rama `feat/agent-N-...`** (nunca crea otra rama).
2. **Micro-commits:** cada carril trabaja en 3 micro-pasos (`test(...)` -> `feat(...): dominio/servicio` -> `feat(...): ui`) y hace `git commit` apenas pasa cada paso.
3. **Bitácora `.handoff.md` (ignorada en git):** al terminar cada micro-paso o si nota límite cercano, el agente escribe `.handoff.md` en la raíz de su worktree con 4 secciones:
   - `Hecho`: archivos y tests que ya pasan.
   - `En progreso`: qué estaba editando en el working tree (`git status`).
   - `Bloqueo / último fallo`: comando exacto que falló o siguiente test a escribir.
   - `Siguiente paso exacto`: una instrucción accionable inmediata.
4. **Prompt de relevo universal (copiar y pegar al agente nuevo en el mismo worktree):**
   ```
   Lee AGENTS.md, docs/CONTRATOS.md y docs/TAREAS.md.
   Estás relevando al Agente N que agotó su límite diario en este worktree (rama feat/agent-N-..., tarea T-0XX).
   Restricción estricta: solo modifica archivos dentro de <RUTA_EXCLUSIVA_DEL_CARRIL>. Prohibido tocar src/contracts/, src/storage/storage.ts, src/app/, MEMORY.md, docs/TAREAS.md o docs/Requerimientos.md.

   1. Lee .handoff.md (si existe) y ejecuta: git status && git log -n 5 --oneline && git diff.
   2. Corre los tests del módulo (npx vitest run <RUTA_MODULO>) para confirmar el punto exacto actual. NO rehagas lo que ya pasa pruebas.
   3. Continúa por micro-pasos TDD desde el punto pendiente, haciendo commit tras cada paso en verde y actualizando .handoff.md.
   4. Al terminar, verifica: npm run lint && npm run typecheck && npx vitest run <RUTA_MODULO> && npm run build.
   ```

## Herramientas compatibles
Las dos personas pueden usar herramientas distintas sobre el mismo repositorio.

- **opencode:** lee `AGENTS.md`.
- **Antigravity:** también lee `AGENTS.md` del proyecto.
- **Un solo archivo de reglas:** `AGENTS.md`. No crear `GEMINI.md` ni otros archivos de reglas, porque habría dos fuentes de verdad.
- **Skills:** `.agents/skills/<nombre>/SKILL.md` dentro del proyecto.
- **MCP (context7):** la configuración es distinta en cada herramienta, es personal y no se sube al repositorio.
- **Permisos de comandos:** deja la ejecución de comandos en modo de pedir aprobación.

## Límites conocidos
- OpenRouter con modelos `:free`: 20 peticiones por minuto y 50 por día (1.000 por día si alguna vez compraste 10 créditos o más).
- OpenCode Free: si hay saturación, cambia de modelo con `/models`.
- Contexto: una tarea por sesión y `/compact` si la conversación crece.
- Los canales gratuitos pueden usar tus conversaciones para entrenar. Solo datos inventados. Nunca claves.

## Skills
- Siempre: context7 (documentación vigente de librerías) y ponytail (solución mínima).
- Tareas complejas: using-superpowers.
- Solo en tareas de pantallas: impeccable o ui-ux-pro-max. Elige una sola.
- Evitar: find-skills. Revisa el repositorio de cualquier skill antes de instalarla.

## Cuando se acaban los tokens: modo chat web
Si se acaba la cuota de todos los agentes, se puede seguir usando los modelos desde sus páginas web usando `npm run context`:
```
npm run context -- T-018 src/features/cash/index.ts src/contracts/services.ts
```
En Fedora con `wl-clipboard`:
```
npm run context -- T-018 src/features/cash/index.ts | wl-copy
```

## Prompt de revisión (otro modelo, sin modificar archivos)
```
Eres revisor. No modifiques archivos. Revisa los cambios del PR (git diff HEAD~N...HEAD) contra AGENTS.md, docs/CONTRATOS.md y docs/REGLAS.md. Reporta solo problemas reales: errores con dinero o stock, casos borde sin manejar, datos sensibles expuestos, imports de archivos internos de otro módulo, cambios de contrato no acordados, dependencias nuevas y código duplicado. Para cada uno indica archivo, línea y motivo.
```
