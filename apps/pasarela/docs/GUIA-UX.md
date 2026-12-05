# Guía de UX y lenguaje

Para quien escribe pantallas de la pasarela de **donaciones**. La persona que dona **nunca ha usado una billetera,
ni cripto, ni dólares digitales**. Si una pantalla necesita un manual, está mal.

## Principios

1. **Una decisión por pantalla.** Un botón principal grande; lo demás es secundario.
2. **Siempre en pesos primero.** El monto grande va en COP (`$35.000`); USDC o XLM aparecen
   debajo y más pequeños (`≈ 10,17 dólares digitales`).
3. **Mostrar, no explicar.** Animaciones cortas que muestren el dinero moviéndose
   (cliente → Stellar → comercio) en lugar de párrafos.
4. **Cero instalación para probar.** En "¿Cómo pagas?" la opción de arranque es "Cuenta de prueba"
   (se crea sola); "Mi billetera" conecta Freighter para quien ya tiene una.
5. **Progreso visible.** Todo lo que tarde más de medio segundo muestra pasos con check
   (Creando cuenta ✓ → Recibiendo saldo de prueba ✓ → Activando dólares digitales ✓).
6. **Errores humanos.** Nunca mostrar códigos (`op_underfunded`); decir qué pasó y qué hacer:
   "No te alcanza el saldo. Te faltan 2,10 dólares digitales."
7. **Honestidad.** Mostrar siempre la etiqueta "Red de pruebas · dinero sin valor real". El
   nombre del comercio lo declara quien cobra: decir "nombre declarado".

## Diccionario: qué decir en pantalla

| Término técnico | En pantalla | Explicación corta (tooltip "¿Qué es esto?") |
|---|---|---|
| Wallet / cuenta Stellar | **Tu cuenta** | Como una cuenta bancaria, pero tuya y en internet. |
| USDC / stablecoin | **Dólares digitales** | Siempre valen 1 dólar. Los emite Circle. |
| XLM / lumens | **Lumens (XLM)** | La moneda propia de Stellar; su precio cambia. |
| Path payment | **Conversión automática** | Pagas en una moneda y el comercio recibe otra, en el mismo pago. |
| Trustline | **Activar dólares digitales** | Le dice a tu cuenta que acepte esa moneda. |
| Firmar transacción | **Confirmar el pago** | |
| Memo | **Código del cobro** | Identifica a qué cobro corresponde el pago. |
| Hash / tx | **Número de comprobante** | |
| Testnet | **Red de pruebas** | Igual a la real, pero el dinero no vale nada. |
| Fee | **Costo de la red** | 0,00001 XLM, menos de un centavo. |
| Friendbot | (no se nombra) | "Te regalamos saldo de prueba". |

## Visual

- **Paleta:** fondo tinta `#0B1020`, superficies `#141A2E`, texto `#F4F6FB`, acento lima
  `#C6F432` (acciones), azul `#4C7DFF` (Stellar), verde `#2FD67B` (éxito), coral `#FF6B5B`
  (error), ámbar `#FFB547` (atención). Los tokens viven en `src/styles/tokens.css`.
- **Tipografía:** Plus Jakarta Sans; montos en tamaño 48–64 px con números tabulares.
- **Formas:** tarjetas con radio 20 px, botones tipo píldora de 56 px de alto (táctiles).
- **Iconos:** SVG propios en `src/ui/icons.ts`. No usar emojis de banderas: Windows no los
  dibuja; usar chips con el código del país (`CO`, `US`).
- **Movimiento:** 150–400 ms, `ease-out`. Respetar `prefers-reduced-motion`.
- **Móvil primero:** el checkout se diseña para 375 px de ancho; en escritorio se centra.

## Accesibilidad

- Contraste mínimo 4.5:1 en texto.
- Cambios de estado ("Esperando pago…" → "¡Pago recibido!") en una región `aria-live="polite"`.
- Todo lo clicable es `<button>` o `<a>`, con foco visible.

## Donaciones

- Decir **donar** y **donación**, nunca "pagar" ni "cobro", en las pantallas de quien dona.
- La fundación **no fija el monto de cada donación**: pone una **meta en pesos** para la campaña o
  elige **"Sin límite"**. Quien dona elige libremente cuánto dar.
- El monto en pesos se escribe libremente en un campo grande que arranca vacío: sin atajos ni
  etiquetas. Solo un enlace con monto fijo lo deja escrito.
- La barra de la meta dice "$X de $Y" y el porcentaje; sin meta dice "Sin límite"; al llegar,
  "¡Meta cumplida!". Siempre en pesos.
- Después de donar, mostrar **"Tu donación quedó registrada en Truway"** con el enlace para verificarla.
- La fundación ve el **total donado en pesos** primero; USDC va debajo.
