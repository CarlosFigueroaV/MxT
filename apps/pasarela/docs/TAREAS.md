# Tablero de tareas de la pasarela

Reglas: toma una tarea libre poniendo tu nombre en **Dueño** (un commit solo para eso), haz un
commit por cada paso pequeño y marca `[x]` al terminar (otro commit). Si una tarea es grande,
pártela aquí en subtareas antes de empezar.

Dueños: **Carlos** (agente de Carlos) · **Santiago** (agente de Santiago) · `libre`

## Base

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T1 | Esqueleto Vite + TypeScript | Carlos | [x] |
| T2 | README, guía de UX y este tablero | Carlos | [x] |
| T3 | `lib/amounts.ts`: montos en stroops con BigInt, formato es-CO, + pruebas | Carlos | [x] |
| T4 | `lib/network.ts`: testnet, Horizon, activos XLM y USDC | Carlos | [x] |
| T5 | `lib/charge.ts`: tipo `Charge`, memo `MxT-XXXXXX`, codificar/decodificar enlace, + pruebas | Carlos | [x] |
| T6 | `lib/sep7.ts`: URI `web+stellar:pay`, + pruebas | Carlos | [x] |
| T7 | `styles/tokens.css` y `styles/base.css` según la guía de UX | Carlos | [x] |
| T8 | `index.html` y `src/main.ts` con enrutador por hash (`#/`, `#/cobrar`, `#/pagar/<cobro>`, `#/recibo/<hash>`) | Carlos | [x] |

## Lógica de red

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T9 | `lib/rates.ts`: tasa COP/USD de `open.er-api.com`, caché 10 min, respaldo marcado "estimada" | Carlos | [x] |
| T10 | `lib/quotes.ts`: cotizar con `server.strictReceivePaths`; `sendMax` = cotización + 1 % | Carlos | [x] |
| T11 | `lib/payments.ts`: `payment` o `pathPaymentStrictReceive` con memo; mapa de errores de Horizon a frases claras | Carlos | [x] |
| T12 | `lib/listener.ts`: stream de `payments().forAccount(comercio).cursor('now')`, comparar memo y monto | Carlos | [x] |
| T13 | `wallet/demo.ts`: cuenta de prueba (Keypair + Friendbot + trustline USDC; el cliente cambia 100 XLM a USDC con `pathPaymentStrictSend`) | Carlos | [x] |
| T14 | `wallet/freighter.ts`: conectar Freighter (`@stellar/freighter-api` 6), exigir red TESTNET y firmar | Santiago | [x] |

## Pantallas

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T15 | `ui/dom.ts` (helper `h()`) e `ui/icons.ts` (SVG propios) | Carlos | [x] |
| T16 | Portada: titular, dos tarjetas grandes (Quiero cobrar / Cómo funciona), banda de datos (~5 s, < $0,01, 24/7) | Santiago | [x] |
| T17 | Sección "Cómo funciona" en 3 pasos ilustrados y glosario "Palabras nuevas, explicadas" | Santiago | [x] |
| T18 | Cobrar paso 1: crear cuenta de prueba con pasos animados | Carlos | [x] |
| T19 | Cobrar paso 2: teclado de monto en COP/USD, atajos ($10.000, $35.000, $100.000), conversión en vivo | Carlos | [x] |
| T20 | Cobrar paso 3: QR (pestañas "Cámara del celular" / "Billetera Stellar"), copiar enlace, compartir por WhatsApp | Carlos | [x] |
| T21 | Cobrar: panel en vivo "Esperando pago…" → "¡Pago recibido!" con sonido opcional | Carlos | [x] |
| T22 | Pagar: tarjeta del comercio (nombre declarado, concepto, monto grande) y verificación de que su cuenta existe y acepta USDC | Santiago | [x] |
| T23 | Pagar: elegir moneda (USDC / XLM) con cotización y anillo de cuenta regresiva de 15 s | Carlos | [x] |
| T24 | Pagar: animación de la ruta del dinero (Tú → Conversión en Stellar → Comercio) | Carlos | [x] |
| T25 | Pagar: estados en vivo (Confirmando → Enviando → Confirmado en X s) y celebración | Carlos | [x] |
| T26 | Comprobante `#/recibo/<hash>`: leer la transacción de Horizon y mostrarla como voucher, con enlace a stellar.expert | Santiago | [x] |

## Cierre

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T27 | Accesibilidad: `aria-live`, foco visible, `prefers-reduced-motion` | Santiago | [x] |
| T28 | CI: job de Node que corre `npm ci`, `npm test` y `npm run build` en `apps/pasarela`. Ojo: subir cambios a `.github/workflows/` exige un token con el permiso `workflow` (`gh auth refresh -s workflow`) | Santiago | [x] |
| T29 | Publicar el build (GitHub Pages o Vercel) y poner el enlace en este README: https://carlosfigueroav.github.io/MxT/ con `npm run deploy:pages` | Carlos | [x] |
| T30 | Guion de demo de 1 minuto para la presentación | Santiago | [x] |

## Reto de la fundación (prioridad)

El reto es de **donaciones**: la persona donante no sabe qué es una wallet, la fundación recibe en
su propia cuenta, todo se ve en pesos y cada donación se registra en Truway.

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T31 | Textos: "Cobrar" pasa a "Recibir donaciones" y "Pagar" a "Donar" en toda la UI | Carlos | [x] |
| T32 | Pantalla **Donar** (`#/donar/<enlace>`): fundación, causa, montos sugeridos en pesos ($20.000, $50.000, $100.000, otro), cuenta de prueba en un clic y confirmar | Santiago (base) · Carlos (montos sugeridos en pesos, en `ui/amount-picker.ts`) | [x] |
| T33 | **Registro en Truway:** la donación llama `fund(from, project, source, amount)` de la tesorería `budget-treasury` de la fundación (`project` = SHA-256 de la campaña, `source` = SHA-256 de "donaciones-mxt"), con el cliente de `bindings/typescript/budget-treasury`; mostrar el evento `project_funded` en el comprobante | Carlos (pedido por Carlos; Santiago avisado en el tablero) | [x] |
| T34 | Panel de la fundación: total donado en pesos, número de donaciones y lista en vivo leída de los eventos `project_funded` | Carlos | [x] |
| T35 | Comprobante de donación verificable ("Tu donación quedó registrada en Truway") con enlace a stellar.expert | Santiago | [x] |
| T36 | **Meta de la campaña:** la fundación pone una meta en pesos o elige "Sin límite"; quien dona elige su monto y ve la barra de avance (en donar, el panel y el éxito) | Carlos | [x] |

## Pendientes por revisar (asignadas a Carlos por Santiago)

Santiago terminó la parte de pantallas, comprobante, accesibilidad, CI y el formulario de campaña
(ya publicado). Esto es lo que falta revisar. Carlos: marca `[~]` cuando empieces y `[x]` al terminar,
un commit por paso.

### Calidad y pruebas

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T37 | **Medir la cobertura.** Falta `@vitest/coverage-v8`: instálalo, agrega `npm run test:coverage` y súbelo al CI. Las pantallas (`pages/`) y los componentes (`ui/`) no tienen pruebas; la regla del repo exige 80 %. **Hecho (Carlos):** `npm run test:coverage` con umbral de 80 %; hoy 98 % de sentencias y 91 % de ramas, 144 pruebas (lib, ui, pages y el enrutador, con happy-dom). **Falta solo el CI:** el token de Carlos no tiene el permiso `workflow`; Santiago, cambia `- run: npm test` por `- run: npm run test:coverage` en `.github/workflows/pasarela.yml` | Carlos | [x] |
| T38 | **E2E dentro del repo.** Hoy el flujo completo (campaña → enlace → donar → comprobante → panel) solo se probó con scripts locales que no están en el repositorio. Súbelo como prueba Playwright que corra contra testnet, aparte de `npm test` para no hacerlo lento. **Hecho (Carlos):** `e2e/donacion.spec.ts` con `npm run test:e2e`. Contra el build de producción y testnet real: la fundación crea su campaña con meta, alguien dona $20.000 sin billetera, abre su comprobante y la donación aparece en el panel. Pasa en unos 30 s y falla si hay errores de consola o violaciones de la CSP. Usa el Chrome instalado (`PW_CHANNEL` para otro). No está en el CI porque depende de testnet; si se quiere, Santiago puede agregar un job manual (`workflow_dispatch`) | Carlos | [x] |
| T39 | **Prueba en dispositivos reales.** Escanear el QR con un celular en la misma red Wi-Fi, Freighter en testnet, Safari de iPhone y Chrome de Android; revisar pantallas de 320 a 1920 px. Anota los hallazgos aquí. **En curso (Carlos); la parte automática está hecha:** `e2e/pantallas.spec.ts` revisa portada, Recibir donaciones, Donar, panel y comprobante a 320, 375, 390, 768, 1024, 1440 y 1920 px, y guarda una captura de cada una. Solo falló Recibir donaciones a 320 px: la tarjeta medía 371 px y se cortaba a la derecha. Arreglado en a6bffe9. **Falta una persona con los equipos:** escanear el QR con un celular en la misma Wi-Fi, donar con Freighter en testnet y probar en Safari de iPhone y en Chrome de Android | Carlos | [~] |

### Seguridad y rendimiento

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T40 | **Revisión de seguridad** del flujo de donación: la llave secreta de la cuenta de prueba vive en `sessionStorage` (`wallet/demo.ts`), validar que `charge.ts` rechace enlaces manipulados (montos, cuentas, tesorería, meta), agregar una política CSP en `index.html` y comprobar que ningún texto del enlace entra como HTML. Corre el agente `security-reviewer` y deja pruebas por cada hallazgo. **Hecho (Carlos):** informe en `docs/SEGURIDAD.md`. Corregido: solo se dona a tesorerías con el WASM oficial de budget-treasury (un enlace manipulado podía apuntar a un contrato que moviera más dinero), montos fuera de rango, JSON dañado, CSP en el build (0 violaciones en Chrome) y bloqueo dentro de iframes. No hay XSS. La llave de prueba en `sessionStorage` queda aceptada solo para testnet. El agente `security-reviewer` no existe aquí: la revisión fue manual | Carlos | [x] |
| T41 | **Tamaño del paquete.** El JS pesa 660 kB (147 kB comprimido) y Vite avisa. Separa `@stellar/stellar-sdk` con `import()` dinámico en Donar y Recibir donaciones y mide la carga en móvil con 4G. **Hecho (Carlos):** cada pantalla se descarga al abrirla (`import()` en `main.ts`). La portada pasa de 147 kB a 4 kB de JS comprimido; la librería de Stellar (124 kB comprimido) solo se descarga en Donar, Recibir donaciones, el panel y el comprobante. Medido en el sitio publicado, Pixel 7 con CPU 4 veces más lenta y sin caché: portada en 4G de 2,28 s a 1,65 s (4G lento: de 2,61 s a 1,73 s); Donar en 4G de 2,29 s a 1,94 s (4G lento: de 2,60 s a 2,18 s). Vite ya no avisa | Carlos | [x] |

### Producto y decisiones

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T42 | **Historial del panel limitado.** `campaignDonations` (`lib/truway.ts`) solo mira unos 6 días atrás porque el RPC no guarda más. Una campaña vieja pierde donaciones en el panel y la barra de meta baja. Decide: guardar el ledger inicial dentro del enlace de la campaña, o leer por transacciones desde Horizon, o documentar el límite. **Hecho (Carlos), ver `docs/DECISIONES.md`:** la barra de meta no baja, porque el total sale de `funds()`, que es estado del contrato. Solo la lista y las gráficas ven ~7 días de eventos. Guardar el ledger en el enlace no sirve (el RPC borra los eventos) y Horizon no lista llamadas por contrato. Decisión: el panel dice "Además, $X en donaciones de hace más de 7 días" y, para producción, un indexador o el backend de Truway | Carlos | [x] |
| T43 | **Una tesorería por fundación.** Todas las campañas usan la tesorería de demostración `TRUWAY.demoTreasury`, así que sus donaciones se mezclan en el contrato. Con Truway: definir si cada fundación despliega o inicializa la suya y cómo se crea sin llaves de mainnet. **Propuesta lista (Carlos), falta decisión de Truway; ver `docs/DECISIONES.md`.** Probado en testnet: una cuenta de prueba despliega su propia tesorería con el WASM oficial ya subido en 2,4 s y 0,17 XLM, y pasa la verificación de T40. Falta definir quiénes son los dos administradores, si Truway lleva un registro de fundaciones verificadas y el camino a mainnet sin llaves en el navegador. **Hecha en la demostración por Santiago** (19fcf2b, d8b865e, fe2f0cb, 4d1b41f): la primera campaña de cada fundación despliega su propia tesorería con el WASM oficial, en segundo plano, y las campañas anteriores se siguen leyendo de la de demostración. El segundo administrador se deriva de la llave de la fundación: sirve para probar el recorrido, no para producción. Lo que falta para producción sigue siendo decisión de Truway (`docs/DECISIONES.md`) | Carlos, Santiago | [x] |
| T44 | **Pago en pesos (Abroad Finance).** Hoy el peso es solo cotización y no hay retiro a COP. Su API es solo de producción y sin sandbox: decidir con Truway si se integra, quién guarda las credenciales y cómo se prueba sin dinero real. No poner llaves en el repositorio. **Propuesta lista (Carlos), falta decisión de Truway; ver `docs/DECISIONES.md`.** El retiro a pesos como gasto de la tesorería: pago en USDC, aprobado por el segundo administrador, a la dirección de depósito que da Abroad. No hay credenciales en el navegador ni en el repositorio. Falta definir backend de Truway o app de Abroad, cómo probar sin sandbox (retiro real con tope, hecho por Truway) y quién hace el KYC | Carlos | [~] |
| T45 | **Conservar la cuenta de prueba (propuesta, sin confirmar).** La cuenta de la fundación se pierde al cerrar la pestaña. Opción: guardarla en `localStorage` con un botón "Guardar mi acceso". Santiago aún no la aprobó: confirmar antes de hacerla. **Hecha por Santiago** en 4a53a48 y 324308e: la cuenta de prueba se guarda en `localStorage` y, si se queda sin saldo, se ofrece empezar con una nueva. El riesgo de guardar la llave ahí está en `docs/SEGURIDAD.md`, punto 7 | Santiago | [x] |

### Lo nuevo por revisar (5 de diciembre)

Santiago agregó pago con billetera, monto libre, Mis donaciones en su propia pantalla, "← Volver" que regresa a la pantalla anterior y más animaciones (`src/styles/motion.css`). Carlos, estas tareas son tuyas: toma una poniendo tu nombre en un commit propio, como siempre.

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T46 | **CANCELADA (Santiago): se quitó la opción de conectar billetera de la pantalla de donar; quien dona solo usa la cuenta de prueba que se crea sola.** (Texto original:) **Probar "Mi billetera" con Freighter real en testnet.** Solo hay pruebas con billeteras simuladas. Prueba tres casos con la extensión: (1) cuenta recién creada sin fondos, que debe pedir saldo a Friendbot y activar los dólares digitales; (2) cuenta con XLM pero sin USDC, que debe dejar donar con lumens y avisar si se elige dólares digitales; (3) cuenta con USDC. Revisa también qué pasa si Freighter está en la red real, si se rechaza el permiso y si se rechaza la firma. Código: `wallet/prepare-wallet.ts`, `ui/payer-choice.ts`, `wallet/freighter.ts`. Anota los hallazgos aquí. **Revisión de código hecha (Carlos); falta la prueba con la extensión.** No usé Freighter real: instalarla crea una billetera con frase de recuperación que también sirve en la red real, y en este repo no se generan llaves de mainnet. Hay que probarla en un equipo con Freighter ya configurada en Testnet. Repasé los casos con pruebas unitarias. (1) Cuenta nueva sin fondos: se pide saldo a Friendbot y se firma la activación de dólares digitales. (2) Cuenta con XLM sin USDC: con lumens dona. Con dólares digitales le pedía firmar la activación y solo después le decía que no le alcanzaba; ahora avisa antes, sin firma ni costo (7157fc4). (3) Cuenta con USDC: revisa el saldo y dona. Red real: no conecta y explica que hay que cambiar a Testnet; además, cada firma va atada a la red de pruebas y no sirve en la real. Permiso rechazado: lo dice. Si la persona tardaba más de 90 s, decía "No encontramos Freighter"; ahora dice que la billetera no respondió (b5ab52a). Firma rechazada: lo dice, y si la extensión falla ya no se ve su error técnico (c1d0d92). **Sugerencia:** al conectar una billetera sin dólares digitales, dejar elegidos los lumens | Carlos | [~] |
| T47 | **E2E del flujo nuevo.** Ya escribe el monto en `e2e/donacion.spec.ts`. Falta: donar y ver "Mis donaciones (botón en la portada → `#/mis-donaciones`)", abrir "Ver campaña" y que "← Volver" regrese a Mis donaciones; entrar directo a un panel y que "← Volver" lleve a la portada; y agregar `#/mis-donaciones` y la pantalla de éxito a `e2e/pantallas.spec.ts` (320 a 1920 px). **Hecho (Carlos):** `e2e/donacion.spec.ts` dona y luego abre Mis donaciones desde la portada, entra a "Ver campaña" y comprueba que "← Volver" regresa a Mis donaciones. Otra prueba abre un panel directo y "← Volver" lleva a la portada. `e2e/pantallas.spec.ts` agrega Mis donaciones (con una donación guardada de nombre largo) y la pantalla de éxito (una donación real en testnet, revisada a cada ancho). Las 9 pruebas pasan. Hallazgo arreglado: a 320 px el botón "Mis donaciones" de la cabecera se partía en dos líneas (c3fea01). **Ojo, Santiago:** desde 10a269a ninguna pantalla enlaza Mis donaciones (la portada quitó el botón), así que quien donó solo llega escribiendo `#/mis-donaciones`. Si fue a propósito, está bien; si no, falta un enlace, por ejemplo en la portada o en la pantalla de éxito. La prueba E2E ya la abre por su dirección (391806b) | Carlos | [x] |
| T48 | **Movimiento y rendimiento.** La aurora de fondo, la entrada escalonada y el aro del botón de donar animan en todas las pantallas. Mídelos en un celular de gama baja (o con CPU 4 veces más lenta): fotogramas, CLS e INP, y comprueba `prefers-reduced-motion`. Si pesan, quita la aurora en móviles. Código: `styles/motion.css`. **Hecho (Carlos):** las mediciones corren con `npm run test:e2e:medir` (de a un navegador) y lo de reducir movimiento en `e2e/movimiento.spec.ts`. Con la CPU 4 veces más lenta (Pixel 7 simulado), portada y Donar: entrada escalonada 58–59 fps; con aurora y aro del botón, 60 fps sin tirones; sin aurora, igual (60 fps). CLS 0 e INP 72 ms en las dos (bueno es ≤ 0,1 y ≤ 200 ms). **La aurora no pesa y se queda:** anima solo `transform` con `will-change`, fuera del hilo principal. **Hallazgo arreglado (4104101):** con "reducir movimiento" seguían animándose la moneda del diagrama de la portada y el brillo de la barra de la meta, porque la regla global (`*`) no alcanza `::before` ni `::after`. Ahora una prueba revisa que no quede nada animándose en portada, Donar y panel. **Límite:** bajar la CPU no simula la GPU de un celular barato; falta mirarlo en uno real (va con T39) | Carlos | [x] |
| T49 | **Probar el login de la fundación en dos equipos.** Santiago ya lo construyó sin servidor: correo y contraseña (`#/ingresar`, `#/ingresar/cobrar`), `#/fundacion` y el código de acceso (`#/codigo`); decisión en `docs/DECISIONES.md`. Prueba: crea una fundación en un equipo, crea una campaña, inicia sesión con el mismo correo en otro navegador y comprueba que salen las mismas campañas; prueba contraseña mala, correo repetido, "Salir" y el código de acceso. Anota si los textos se entienden y si 8 caracteres de contraseña es poco. Correo verificado y recuperar contraseña quedan como decisión de Truway. **Hecho (Carlos), con `e2e/fundacion.spec.ts` en testnet.** Cada "equipo" es un navegador nuevo, sin nada guardado. El equipo 1 crea la fundación con correo y contraseña, completa "Ya casi está" y crea una campaña, y alguien dona $5.000. El equipo 2 entra con el código de acceso y ve la misma campaña y las mismas cifras (recaudado, campañas, donaciones, donantes). El equipo 3 escribe el correo en mayúsculas y la contraseña mal, y sale "Correo o contraseña incorrectos"; con la correcta ve lo mismo. "Salir" pide confirmar, olvida la fundación y la portada vuelve a ofrecer "Ingresar". Un código vacío, uno al que le falta una letra y uno de una cuenta que no existe muestran cada uno su mensaje y no dejan entrar. **Arreglado:** en Mi fundación sin sesión, el enlace "Entrar con mi código" llevaba al correo; ahora dice "Iniciar sesión" (77f1aaf). "Crea tu fundación" no advertía contra reusar la contraseña del correo, y la dirección de la cuenta es pública: quien sepa el correo puede adivinar la contraseña en su equipo. Ahora pide una contraseña nueva, nunca la del correo (886c0f9, `docs/SEGURIDAD.md`). **Textos:** se entienden; solo "Nunca escribas aquí la llave de una cuenta o billetera real" (en `#/codigo`) usa "llave", que la guía no explica. Sugerencia: "el código secreto de una billetera real" | Carlos | [x] |
| T50 | **Accesibilidad de lo nuevo con teclado y lector de pantalla.** Revisa "¿Cómo pagas?" y "¿Con qué donas?" (hoy son botones con `aria-pressed`; evalúa si deben ser un grupo de opciones con `role="radio"`), el orden de foco en la pantalla de éxito, y que "← Volver" y el botón "Mis donaciones" se anuncien bien. axe da 0 problemas, pero no cubre esto. **Hecho (Carlos).** (1) "¿Con qué donas?" rehacía sus tarjetas cada 15 s y al elegir, y quien usa teclado perdía el foco: ahora se actualizan sin reemplazarse (d777ccf). (2) Sí debía ser un grupo de opciones: ahora es `role="radiogroup"` con `role="radio"`; Tab entra por la elegida y las flechas cambian de opción, saltando la que no tiene conversión (d54e4e2). (3) "¿Tienes billetera?" ya no es un grupo, es un solo botón: al conectar ya no suelta el foco (`aria-disabled` en vez de `disabled`) y el lector anuncia "Pagas con tu billetera" (5c7d864). (4) Al donar, el botón Donar desaparece: el foco pasa al título "¡Gracias por donar…!" (23017ca). (5) "← Volver" se anuncia "Volver" sin leer la flecha (74ed28b). (6) "Mis donaciones" ya se anunciaba bien: es un enlace con su nombre. Pruebas: unitarias y `e2e/teclado.spec.ts` en Chrome. **Falta:** escucharlo con NVDA o VoiceOver de verdad. **Sugerencia:** "Con meta / Sin límite" en Recibir donaciones usa `aria-pressed`; podría ser otro grupo de opciones | Carlos | [x] |
| T51 | **Conversión a pesos con la TRM oficial.** El peso se calculaba con una tasa genérica (open.er-api.com) y, sin red, con 3.440 fijo. Ahora `lib/rates.ts` usa la TRM vigente hoy en Colombia (Superintendencia Financiera, datos abiertos en datos.gov.co); la del mercado queda de respaldo y, sin red, 3.520 marcado como estimado. La pantalla de donar y el panel de la campaña dicen con qué tasa convierten ("Tasa: TRM oficial de hoy, $3.523,12 por dólar"). La TRM se guarda en el navegador hasta que vence, así la demo no depende de que datos.gov.co responda en ese momento; `e2e/tasa.spec.ts` lo prueba en Chrome con la CSP | Carlos | [x] |

### Lo nuevo del 6 de diciembre

Santiago cambió la tarjeta de prueba por un pago en pesos de verdad con Pollar (en su modo de pruebas), y agregó la tesorería propia de cada fundación (T43) y el retiro de lo recaudado. Carlos adaptó las pruebas de punta a punta y corrigió cuánto se registra en Truway.

| # | Tarea | Dueño | Estado |
|---|---|---|---|
| T52 | **Retirar lo recaudado.** Desde "Mi fundación", cada campaña puede retirar lo recaudado a la cuenta de la fundación (`lib/withdraw.ts`, `ui/withdraw-box.ts`): presupuesto y pago en la tesorería, cada uno propuesto y aprobado (4 transacciones). Lo recaudado que se muestra suma lo retirado, así la meta no baja. Es una simulación: pasar esos dólares digitales a pesos sigue pendiente (T44). Commits 84d9919, 6c339c6, dd0f5c2, 7a7ea2a, 5422c69; prueba de punta a punta en 7f36d2b | Santiago | [x] |
| T53 | **Tarjeta de prueba antes de donar.** Un formulario de tarjeta que no cobra nada, para que donar se sienta como un pago conocido (`ui/card-form.ts`, 7ef2773; sin avisos de prueba desde a75c41a). Desde que llegó Pollar (T54), solo se usa en los enlaces sueltos, sin tesorería | Santiago | [x] |
| T54 | **Pago en pesos con Pollar.** En las campañas con tesorería, quien dona solo escribe el monto en pesos y paga en el sandbox de Pollar, un ancla de Stellar (`lib/pollar.ts`, `ui/pollar-step.ts`): se habilitan los pesos digitales (COP) en su cuenta, se autentica con SEP-10, se prepara un depósito SEP-24 con la página visible (para que funcione en el celular) y se espera a que llegue el COP. `lib/cop-to-usdc.ts` lo cambia a USDC con un *path payment* y se registra con `fund()`. Límites del sandbox: $4.000 a $20.000 por pago y unos $80.000 al día por cuenta; si Pollar avisa el tope, se ofrece una cuenta de prueba nueva. Pollar cobra 1 % + $400, y el saludo, el comprobante y Mis donaciones muestran lo que llegó de verdad. Commits 5f96e13 a 1ebbb6c | Santiago | [x] |
| T55 | **Registrar en Truway lo que valen los pesos pagados.** Se registraba el USDC que daba el mercado de testnet, cuyos precios son arbitrarios (unos 417 pesos por dólar, contra una TRM de 3.523): $4.550 pagados en Pollar entraban como 10,92 USDC y subían la meta como si fueran $38.500. Ahora `usdcToRegister` (`lib/cop-to-usdc.ts`) registra el equivalente de los pesos recibidos con la TRM, sin pasar de lo que llegó de verdad (422761f, 5212a65) | Carlos | [x] |
| T56 | **Pruebas de punta a punta con Pollar.** Con el cambio a Pollar, las pruebas que pagaban con la tarjeta o buscaban "¿Con qué donas?" en campañas con tesorería fallaban. `e2e/pollar.ts` paga en el sandbox de Pollar como lo haría una persona (abre su ventana y recorre sus cinco pasos). Donación, pantallas (ahora también el paso de Pollar, con el aviso del tope), fundación en tres navegadores, movimiento y rendimiento pagan o esperan como en la app nueva; teclado usa un enlace sin tesorería y espera a que Horizon cotice los lumens. Las 18 pruebas pasan juntas. Fundación reintenta una vez si Pollar o la red de pruebas tardan | Carlos | [x] |
| T57 | **Textos del paso de Pollar sin palabras técnicas.** `ui/pollar-step.ts` dice "Pollar · sandbox", "pasarela real en modo sandbox. Solo testnet", "Abrir pasarela · 20.000 COP" y "Te llegaron 4.550 COP a tu cuenta", y la guía de UX pide no usar palabras técnicas sin explicarlas. Propuesta: "modo de prueba" en vez de "sandbox" y "testnet", y "$20.000" o "pesos" en vez de "COP". La ventana de Pollar dice "wallet", pero esa no es nuestra. Ajustar `ui/pollar-step.test.ts` y `e2e/pollar.ts` si cambia el botón | libre | [ ] |
