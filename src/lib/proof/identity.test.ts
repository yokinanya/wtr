import { describe, expect, it } from "vitest"

import { deriveAssetKey } from "../watermark/frame"
import { createProof } from "./create"
import { generateIdentity, importIdentity, publicKeyFile, verifyPublicKeyFile } from "./identity"

const ASSET_ID_BYTES = 16
const SHA256_HEX_LENGTH = 64
const TEST_DIMENSION = 1
const TEST_PROFILE = Object.freeze({ creator: "Example Artist", email: "artist@example.com" })

describe("public/private identity", () => {
  it("exports and imports a matching private key", async () => {
    const generated = await generateIdentity(TEST_PROFILE)
    const restored = await importIdentity(JSON.stringify(generated.privateFile))
    expect(restored.masterKey).toEqual(generated.identity.masterKey)
    expect(restored.publicKeyJwk).toEqual(generated.identity.publicKeyJwk)
  })

  it("rejects a private file with an unrelated public key", async () => {
    const first = await generateIdentity(TEST_PROFILE)
    const second = await generateIdentity(TEST_PROFILE)
    const mismatched = { ...first.privateFile, publicKeyJwk: publicKeyFile(second.identity).publicKeyJwk }
    await expect(importIdentity(JSON.stringify(mismatched))).rejects.toThrow("不匹配")
  })

  it("derives stable but distinct keys for different images", async () => {
    const generated = await generateIdentity(TEST_PROFILE)
    const firstAsset = new Uint8Array(ASSET_ID_BYTES)
    const secondAsset = new Uint8Array(ASSET_ID_BYTES)
    secondAsset[ASSET_ID_BYTES - 1] = 1
    const firstKey = await deriveAssetKey(generated.identity.masterKey, firstAsset)
    const repeatedKey = await deriveAssetKey(generated.identity.masterKey, firstAsset)
    const secondKey = await deriveAssetKey(generated.identity.masterKey, secondAsset)
    expect(repeatedKey).toEqual(firstKey)
    expect(secondKey).not.toEqual(firstKey)
  })

  it("keeps the public key out of generated image proofs", async () => {
    const generated = await generateIdentity(TEST_PROFILE)
    const { proof } = await createProof({
      source: new Blob(["source"]), output: new Blob(["output"]),
      assetId: new Uint8Array(ASSET_ID_BYTES), width: TEST_DIMENSION, height: TEST_DIMENSION,
      markText: "mark", autoWrap: false, exportFormat: "image/png",
      markerFont: "sans", markerFontWeight: 600,
      workStatement: "Statement",
      perceptualFingerprint: "00", signingKey: generated.identity.signingKey,
      requireTimestamp: false,
    })
    expect(proof).not.toHaveProperty("publicKeyJwk")
    expect(proof.publicKeyFingerprint).toHaveLength(SHA256_HEX_LENGTH)
  })

  it("rejects tampering with the self-signed public profile", async () => {
    const generated = await generateIdentity(TEST_PROFILE)
    const exported = publicKeyFile(generated.identity)
    await expect(verifyPublicKeyFile(JSON.stringify(exported))).resolves.toEqual(exported)
    const tampered = { ...exported, profile: { ...exported.profile, creator: "Impostor" } }
    await expect(verifyPublicKeyFile(JSON.stringify(tampered))).rejects.toThrow("自签名无效")
  })
})
