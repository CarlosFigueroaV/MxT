/** Una cuenta que puede firmar pagos: la de prueba (en el navegador) o Freighter. */
export interface Wallet {
  kind: "demo" | "freighter";
  publicKey: string;
  /** Recibe una transacción en XDR y la devuelve firmada. */
  sign(xdr: string): Promise<string>;
}
