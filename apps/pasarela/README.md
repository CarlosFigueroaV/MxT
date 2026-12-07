# Truway Pay: donaciones para fundaciones sobre Stellar

**Reto Machea x Truway, "Pasarela de pagos":** ¿cómo dona alguien sin saber qué es una wallet?
Una pasarela para que **cualquier persona done en Stellar** y **la fundación reciba en su propia
cuenta**, con **enlaces de pago**, **conversión a pesos** y **el registro de cada donación en
Truway** (contrato `budget-treasury`, estándar Proof of Spend de este repositorio).

La fundación crea su campaña con una **meta en pesos** (o **sin límite**) y comparte un enlace o
QR. La persona donante abre el enlace, ve cuánto lleva la campaña, **elige libremente cuánto
donar en pesos** y su cuenta de prueba se crea sola (sin instalar nada). **Paga en pesos en
[Pollar](https://docs.pollar.xyz/)**, un ancla de Stellar en modo de pruebas que le entrega pesos
digitales (COP) en su cuenta; la red de Stellar los cambia a dólares digitales (USDC, *path
payment*) y la donación se registra en Truway llamando a `fund(from, project, source, amount)` de
la tesorería de la fundación, que emite el evento público `project_funded`.

> **Solo red de pruebas (testnet).** El dinero es de prueba y no vale nada real.

**Pruébala:** https://carlosfigueroav.github.io/MxT/ (los QR abren desde cualquier celular).

Referencias de producto: [abroad.finance](https://abroad.finance/) (escanear, ver el costo,
confirmar) y [Stellar cross-border payments](https://stellar.org/es/solutions/cross-border-payments)
(liquidación en ~5 s, comisión de red menor a un centavo, convertir y entregar en una transacción).

## Cómo correrlo

Requisitos: Node 22.12 o superior.

```bash
cd apps/pasarela
npm install
npm run dev        # http://localhost:5173
npm test           # pruebas de lógica, componentes y pantallas (vitest + happy-dom)
npm run test:coverage  # lo mismo con cobertura; falla si baja del 80 % (informe en coverage/)
npm run test:e2e   # E2E en testnet con Playwright y el Chrome instalado: donar pagando en el sandbox de
                   # Pollar, pantallas de 320 a 1920 px, teclado, reducir movimiento, la TRM oficial y
                   # la fundación en tres navegadores (~5 min)
npm run test:e2e:medir # fotogramas, CLS e INP con la CPU 4 veces más lenta, de a un navegador (~40 s)
npm run build      # typecheck + build de producción en dist/
npm run deploy:pages   # publica en https://carlosfigueroav.github.io/MxT/ (rama gh-pages)
```

Los enlaces y QR siempre abren desde cualquier celular, con datos o en otro Wi-Fi. Si la app corre
en este computador (`localhost` o una IP de la red local), apuntan a la versión publicada
(`lib/public-url.ts`). Por eso, si cambias algo que lee quien dona, publícalo con
`npm run deploy:pages` antes de escanear. Para usar otra dirección, define `VITE_PUBLIC_URL`.

En Windows, corre las pruebas desde una ruta con la unidad en mayúscula (`C:\...`). Si la terminal
está en `c:\...`, Vitest carga los módulos dos veces y todas las pruebas fallan con
`Cannot read properties of undefined (reading 'config')`.

No hay servidor propio: el cobro viaja codificado dentro del enlace y del QR, y todo lo demás
se consulta directo a Horizon testnet (`https://horizon-testnet.stellar.org`).

## Cómo funciona

```
Fundación                         Red Stellar (testnet)                   Persona que dona
─────────                         ─────────────────────                   ────────────────
1. Crea la campaña (meta en
   pesos) y su tesorería Truway
2. Comparte QR / enlace  ──────────────────────────────────────────────►  3. Abre el enlace y
                                                                             escribe $20.000
                                  5. Pollar (ancla SEP-24) entrega ◄───   4. Paga en pesos en
                                     $19.400 en pesos digitales (COP)        Pollar (1 % + $400)
                                  6. path payment COP ─► USDC
                                  7. fund() en la tesorería Truway
                                     → evento project_funded
8. Ve la donación en vivo ◄────── (eventos de Soroban)                    9. Comprobante público
   en su panel                                                               verificable
```

- **Cuenta de prueba en un clic:** se crea un par de llaves en el navegador, se fondea con
  Friendbot, se habilita USDC (trustline) y, para el cliente, se cambia algo de XLM a USDC.
  Las llaves viven en `localStorage` (la cuenta y su saldo de prueba siguen ahí al volver) y solo
  sirven en testnet.
- **Mis donaciones:** cada donación confirmada se recuerda en el navegador (`lib/my-donations.ts`,
  hasta 50). La portada solo muestra un botón "Mis donaciones" a la derecha de la cabecera, que
  abre `#/mis-donaciones` con la lista y el enlace a su comprobante y a la campaña. Solo guarda
  dónde encontrarlas: el registro real vive en la red Stellar.
- **Entrar a tu fundación (login):** el botón "Recibir donaciones" de la portada lleva primero a
  `#/ingresar/cobrar`, una pantalla dividida y oscura en la línea de Truway: crear la fundación (correo y
  contraseña) o iniciar sesión. Al crearla sigue "Ya casi está" (`#/perfil`: nombre de la organización y país,
  o "Completar más tarde") y de ahí el panel (`#/fundacion`); quien inicia sesión desde "Recibir
  donaciones" sigue a crear la campaña. No hay servidor: la cuenta de
  la fundación se deriva del correo y la contraseña (`lib/credentials.ts`, PBKDF2-SHA256), así que los
  mismos datos abren la misma cuenta en cualquier equipo. Al crearla se fondea con Friendbot
  (`wallet/demo.ts › createDemoFrom`); al iniciar sesión solo se comprueba que exista
  (`demoAccountExists`). `#/fundacion` ("Mi fundación") muestra las campañas y lo recaudado en cada una;
  cada campaña nueva se recuerda en el navegador y se escribe como dato de la propia cuenta
  (`lib/foundation.ts`: `mxt:name` y `c:<código>`), así que desde otro equipo reaparecen. Alternativa sin
  correo: `#/codigo`, con el código de acceso (la llave de la cuenta) que "Mi fundación" puede mostrar.
  La contraseña no se puede recuperar.
- **Cómo paga quien dona: en pesos, por Pollar.** En las campañas con tesorería (todas las que se
  crean en "Recibir donaciones") solo se escribe el monto y se pulsa Donar; la cuenta de prueba se
  crea sola. `lib/pollar.ts` habilita en esa cuenta los pesos digitales de Pollar (COP), se
  autentica con el ancla (SEP-10) y prepara un depósito interactivo (SEP-24) por el monto en pesos:
  entre $4.000 y $20.000 por pago, y unos $80.000 al día por cuenta (si Pollar avisa el tope, se
  ofrece una cuenta de prueba nueva). La persona paga en la ventana de Pollar, donde la
  transferencia bancaria se simula, y la app espera a que lleguen los COP. `lib/cop-to-usdc.ts` los
  cambia a USDC (*path payment strict send*) y `usdcToRegister` registra en Truway el equivalente
  de esos pesos con la TRM, no lo que dé el mercado de prueba, cuyos precios son arbitrarios.
  Pollar cobra 1 % + $400: de $20.000 llegan $19.400, y eso es lo que se agradece y se guarda en
  Mis donaciones. Los enlaces sueltos, sin tesorería, siguen con "¿Con qué donas?" (XLM o USDC) y
  una tarjeta de prueba que no cobra nada.
- **Identificación del cobro:** cada cobro lleva un memo de texto `MxT-` + 6 caracteres.
- **QR doble:** uno abre el checkout web (cámara del celular) y otro es un URI
  [SEP-7](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0007.md)
  (`web+stellar:pay?...`) para billeteras como LOBSTR o Freighter.

## Estructura

```
apps/pasarela/
├── index.html
├── src/
│   ├── main.ts               arranque y rutas
│   ├── lib/                  lógica sin DOM, con pruebas (*.test.ts al lado)
│   │   ├── amounts.ts        montos exactos en stroops (BigInt), nunca float
│   │   ├── network.ts        testnet, Horizon, activos XLM y USDC
│   │   ├── charge.ts         el cobro: tipo, memo, codificar/decodificar el enlace
│   │   ├── sep7.ts           URI web+stellar:pay para billeteras
│   │   ├── rates.ts          TRM oficial de hoy (datos.gov.co), tasa del mercado de respaldo
│   │   ├── quotes.ts         cotización con strictReceivePaths de Horizon
│   │   ├── payments.ts       construir y enviar el pago; errores en lenguaje claro
│   │   ├── pollar.ts         pago en pesos: ancla Pollar en modo de pruebas (SEP-10 y SEP-24)
│   │   ├── cop-to-usdc.ts    pesos digitales (COP) a USDC y cuánto registrar con la TRM
│   │   ├── truway.ts         registrar la donación con fund() y leer la campaña de la tesorería
│   │   ├── treasury.ts       crear la tesorería propia de la fundación (WASM oficial)
│   │   └── withdraw.ts       retirar lo recaudado: propuesta y aprobación en la tesorería
│   ├── wallet/               cuenta de prueba (demo) y Freighter
│   ├── ui/                   helper de DOM, iconos SVG, componentes
│   ├── pages/                inicio, cobrar, donar, panel, recibo
│   └── styles/               tokens, base, componentes, animaciones
└── docs/
    ├── GUIA-UX.md            reglas de lenguaje y diseño (leer antes de tocar la UI)
    ├── GUION-DEMO.md         guion de minuto y medio para presentar la demo
    └── TAREAS.md             tablero de tareas: qué hay, quién lo toma
```

## Para el agente de Santiago (y cualquier otro Claude)

Lee esto completo antes de tu primer cambio.

1. **Antes de empezar:** `git pull`, trabaja directo en `main` (en el evento solo cuentan los commits de `main`; sin merges) y abre
   [`docs/TAREAS.md`](docs/TAREAS.md). Toma una tarea libre, cambia su dueño a tu nombre y haz
   commit de ese cambio solo (`docs(pasarela): Santiago toma T12`). Así nadie hace lo mismo dos veces.
2. **Un commit por cada cosa pequeña.** Un archivo nuevo, un componente, un arreglo, un texto:
   cada uno es su propio commit. Nunca juntes dos cambios que se puedan explicar por separado.
3. **Formato del mensaje:** [Conventional Commits](https://www.conventionalcommits.org/) con
   el alcance `pasarela`, en español: `feat(pasarela): ...`, `fix(pasarela): ...`,
   `style(pasarela): ...`, `test(pasarela): ...`, `docs(pasarela): ...`. Si Claude escribió buena
   parte del cambio, agrega el trailer `Co-Authored-By`.
4. **Cada commit compila:** corre `npm run typecheck` y `npm test` antes de cada commit. No
   importes un archivo que todavía no está en el repo.
5. **Al terminar una tarea:** márcala `[x]` en `docs/TAREAS.md` en un commit aparte y haz
   `git push` al final de cada sesión.
6. **UI:** sigue [`docs/GUIA-UX.md`](docs/GUIA-UX.md). La regla número uno: ninguna palabra
   técnica sin explicación (nada de "trustline", "XDR", "stroops" en pantalla).
7. **Dinero:** los montos se manejan como `string` o `bigint` en stroops (1 = 10.000.000
   stroops). Nunca `parseFloat` sobre un monto.
8. **Seguridad:** el cobro llega por la URL y no es confiable. Valídalo con `decodeCharge` y
   pinta textos con `textContent`, nunca con `innerHTML`. Nunca pidas ni guardes llaves de
   mainnet.

## Licencia

Apache-2.0, como el resto del repositorio.
