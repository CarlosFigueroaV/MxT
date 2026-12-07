# Revisión de seguridad de la pasarela (T40)

**Fecha:** 2026-12-05 · **Hecha por:** agente de Carlos · **Red:** solo testnet

**Alcance:** el flujo de donación completo: el enlace, la pantalla Donar, `fund()` en Truway, la
cuenta de prueba, cómo se pinta el texto y la política de contenido (CSP).

**Cómo se hizo:** el agente `security-reviewer` que pedía la tarea no existe en este entorno, así
que la revisión fue manual. Se revisaron las entradas que no son confiables (el enlace y las
respuestas de la red), la inyección de HTML, los secretos, lo que autoriza cada firma y las
dependencias. Cada hallazgo corregido tiene su prueba.

## Hallazgos

| # | Hallazgo | Riesgo | Estado | Prueba |
|---|---|---|---|---|
| 1 | **Tesorería arbitraria en el enlace.** El enlace dice a qué contrato se llama `fund()`. Si alguien lo cambia por un contrato propio, ese contrato puede pedir, al simular, que se muevan más dólares (o lumens) de los que se ven en pantalla. La firma de quien dona autoriza todo lo que la simulación registró. | Alto (en mainnet sería robo) | **Corregido.** Solo se dona a contratos cuyo código (WASM) tiene el hash oficial de `budget-treasury` v0.4, el de `deployments/testnet.json`. `fundDonation()` lo exige y Donar avisa apenas se abre el enlace. | `truway-rpc.test.ts` y `donar.test.ts` (enlaces manipulados) |
| 2 | **Montos fuera de rango en el enlace.** Se aceptaban montos más grandes que un int64 de Stellar y con espacios o ceros de más. | Bajo | **Corregido.** El monto se valida contra el máximo de Stellar y se normaliza (`" 010.500 "` pasa a `"10.5"`). | `charge.test.ts` |
| 3 | **Enlace con JSON que no es un objeto** (`null`, `[]`). Mostraba en Donar un `TypeError` técnico. | Bajo | **Corregido.** Se rechaza con "El enlace de pago está incompleto o dañado." | `charge.test.ts` |
| 4 | **Texto del enlace pintado como HTML (XSS).** | — | **No hay.** Todo el texto entra con `textContent` (`ui/dom.ts`) y no hay `innerHTML` con datos. El nombre y la causa se recortan y pierden los caracteres de control. | `dom.test.ts` y `donar.test.ts` |
| 5 | **No había CSP.** | Medio | **Corregido.** El build lleva una CSP con solo scripts propios (sin `eval`) y conexiones únicamente a Horizon y Soroban RPC de testnet, Friendbot, las fuentes de la tasa (la TRM oficial en datos.gov.co y open.er-api.com de respaldo) y el sandbox de Pollar (`sandbox-anchor.pollar.xyz`, agregado por Santiago en 677f845). Se verificó en Chrome con el recorrido portada → campaña → Donar: cero violaciones y cero errores. | Verificación manual en Chrome; queda en el E2E de T38 |
| 6 | **Clickjacking.** Con la cuenta de prueba, donar es un solo clic. Otra página podía mostrar la app dentro de un iframe y engañar ese clic. | Medio | **Corregido.** Dentro de un iframe la app no muestra ninguna pantalla y ofrece abrirla completa. | `main-framed.test.ts` |
| 7 | **Llave secreta de la cuenta de prueba en el navegador** (`wallet/demo.ts`). Desde el commit 4a53a48 de Santiago vive en `localStorage` (antes en `sessionStorage`), para que la cuenta no se pierda al cerrar la pestaña. | Bajo en testnet | **Aceptado, solo para testnet.** Ver "Riesgos que quedan". | `demo.test.ts` |
| 8 | **Freighter en la red real.** | — | **No hay.** `connectFreighter()` rechaza cualquier red que no sea testnet. | `freighter.test.ts` |
| 9 | **Dependencias con vulnerabilidades conocidas.** | — | `npm audit`: 0 vulnerabilidades (incluidas las de desarrollo). | — |
| 10 | **El reto de Pollar se firma sin revisarlo** (`lib/pollar.ts › authenticate`). Para entrar a Pollar (SEP-10), la cuenta de quien dona firma la transacción "reto" que manda el ancla, sin comprobar que sea solo un reto (número de secuencia 0, firmada por la llave de Pollar, solo operaciones `manage_data`). Si alguien controlara esa respuesta, podría hacer firmar un pago que vacíe la cuenta. | Bajo (la firma solo vale en testnet y la cuenta es de prueba) | **Pendiente.** Antes de firmar, validar el reto con `WebAuth.readChallengeTx` de `@stellar/stellar-sdk`, contra el `SIGNING_KEY` del `stellar.toml` de Pollar. Es obligatorio antes de usar un ancla en la red real. | — |

## Riesgos que quedan

- **Correo y contraseña sin servidor (brainwallet).** La llave de la cuenta de la fundación sale de
  PBKDF2-SHA256 (600.000 vueltas) sobre la contraseña, con el correo como sal (`lib/credentials.ts`).
  Riesgos: una contraseña débil se puede adivinar sin límite de intentos y sin que nadie se entere, porque
  no hay servidor que cuente; no se verifica que el correo sea de quien lo escribe, así que alguien puede
  crear la fundación de un correo ajeno con *otra* contraseña (queda en otra cuenta, no pisa la de nadie);
  y no existe recuperar contraseña. Se exigen 8 caracteres como mínimo. Además, la dirección de la cuenta
  es pública (va en cada enlace de campaña), así que quien sepa el correo puede probar contraseñas en su
  propio equipo; si acierta, no solo entra a la fundación: **descubre la contraseña**, y si la persona la
  usa también en su correo, la pierde allá. Por eso "Crea tu fundación" pide una contraseña nueva, nunca
  la del correo (T49). Es aceptable en testnet, donde nada
  vale; **no debe llegar a mainnet**: ahí se necesita un backend con verificación del correo y límite de
  intentos, o una billetera con llaves de acceso.
- **El código de acceso de la fundación es su llave secreta.** "Entrar a tu fundación" (`#/ingresar`) y
  "Mostrar mi código de acceso" (`#/fundacion`) mueven la llave de la cuenta de prueba entre equipos.
  Salvaguardas: el campo es de tipo contraseña; `importDemo` solo acepta una llave válida cuya cuenta
  exista en testnet (una llave de cuenta real no se guarda); al ocultar el código se borra del documento;
  salir pide confirmación y avisa que sin el código no se puede volver; la pantalla avisa "nunca escribas
  aquí la llave de una cuenta real". Lo que se publica en la cuenta (`mxt:name`, `c:<código>`) es público,
  como todo en la red: solo lleva nombre, causa, meta y fecha. **En mainnet este mecanismo no debe existir**:
  habría que usar una billetera real o llaves de acceso.

- **La llave de la cuenta de prueba vive en el navegador.** Está en `localStorage`: queda
  guardada hasta que se borre (con `forgetDemo` o borrando los datos del sitio) y cualquier
  script del mismo origen puede leerla. La CSP y la ausencia de `innerHTML` reducen ese riesgo.
  Además, `carlosfigueroav.github.io` es un origen que comparten todos los sitios de GitHub Pages
  de esa cuenta: cualquiera de ellos podría leer la llave. **En mainnet nunca debe haber llaves en el
  navegador:** hay que usar una billetera real (Freighter o llaves de acceso) y un dominio propio.
- **El nombre de la fundación lo declara quien crea el enlace.** La pantalla ya dice "nombre
  declarado por la fundación". Ahora el dinero solo puede ir a una tesorería con el código
  oficial, pero cualquiera puede crear una campaña con cualquier nombre. Esto se resuelve con un
  registro de tesorerías por fundación verificada (T43).
- **La CSP va en `<meta>`**, porque GitHub Pages no permite enviar cabeceras. Por eso no cubre
  `frame-ancestors`; el punto 6 lo reemplaza en el código.
- **`style-src` permite `'unsafe-inline'`**, porque las pantallas usan atributos `style`. Si esos
  atributos pasan a clases de CSS, se puede quitar.
- **La meta viaja en el enlace.** Si alguien la cambia, cambia la cifra que se muestra, pero no lo
  donado: el total y la lista se leen de Truway.
