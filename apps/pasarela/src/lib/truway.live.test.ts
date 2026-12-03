import { Asset, BASE_FEE, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { toStroops } from "./amounts";
import { ASSETS, NETWORK, horizon } from "./network";
import { TRUWAY, campaignDonations, campaignTotal, fundDonation } from "./truway";
import type { Wallet } from "../wallet/types";

// Prueba contra testnet real. Solo corre con LIVE=1:  LIVE=1 npx vitest run truway.live
const live = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.LIVE === "1";

describe.skipIf(!live)("Truway en testnet (LIVE=1)", () => {
  it("una donación queda en el total y en los eventos de la campaña", async () => {
    const kp = Keypair.random();
    await fetch(`${NETWORK.friendbotUrl}/?addr=${kp.publicKey()}`);
    const account = await horizon().loadAccount(kp.publicKey());
    const setup = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
      .addOperation(Operation.changeTrust({ asset: ASSETS.USDC.asset() }))
      .addOperation(Operation.pathPaymentStrictSend({ sendAsset: Asset.native(), sendAmount: "20", destination: kp.publicKey(), destAsset: ASSETS.USDC.asset(), destMin: "0.0000001" }))
      .setTimeout(60)
      .build();
    setup.sign(kp);
    await horizon().submitTransaction(setup);

    const wallet: Wallet = {
      kind: "demo",
      publicKey: kp.publicKey(),
      async sign(xdr) {
        const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
        tx.sign(kp);
        return tx.toXDR();
      },
    };
    const campaign = `prueba-${kp.publicKey().slice(-6)}`;
    const reg = await fundDonation(wallet, TRUWAY.demoTreasury, campaign, "1.5");
    expect(reg.total).toBe(toStroops("1.5"));
    expect(await campaignTotal(TRUWAY.demoTreasury, campaign)).toBe(toStroops("1.5"));
    const { donations } = await campaignDonations(TRUWAY.demoTreasury, campaign);
    expect(donations[0]).toMatchObject({ from: kp.publicKey(), amount: toStroops("1.5"), txHash: reg.hash });
  }, 120_000);
});
