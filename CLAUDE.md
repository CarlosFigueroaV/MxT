# Instrucciones para agentes Claude en este repositorio

Este repositorio tiene dos partes:

- **Contratos Soroban (Rust)** en `contracts/` y `packages/`: siguen `CONTRIBUTING.md`.
- **Pasarela de pagos MxT Pay (TypeScript)** en `apps/pasarela/`: el trabajo del reto Machea x
  Truway.

## Si vas a trabajar en la pasarela

1. Lee `apps/pasarela/README.md` (sección "Para el agente de Santiago") y
   `apps/pasarela/docs/GUIA-UX.md` antes del primer cambio.
2. Toma una tarea de `apps/pasarela/docs/TAREAS.md` poniendo tu nombre, en un commit propio.
3. **Un commit por cada cambio pequeño**, en Conventional Commits con alcance `pasarela` y en
   español. Corre `npm run typecheck` y `npm test` en `apps/pasarela` antes de cada commit.
4. Rama de trabajo: `feat/pasarela-pagos`. Haz `git pull` al empezar y `git push` al terminar.
5. Solo testnet. Nunca pidas, generes ni guardes llaves de mainnet.
