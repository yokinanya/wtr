import { describe, expect, it } from "vitest"

import { decodeBch, encodeBch, numberToBits } from "./bch"

describe("BCH(15,7,5)", () => {
  it("all codewords have minimum distance five", () => {
    const codewords = Array.from({ length: 128 }, (_, value) =>
      encodeBch(numberToBits(value, 7)),
    )
    let minimum = 15
    codewords.forEach((left, index) => {
      codewords.slice(index + 1).forEach((right) => {
        const distance = left.reduce((sum, bit, offset) => sum + Number(bit !== right[offset]), 0)
        minimum = Math.min(minimum, distance)
      })
    })
    expect(minimum).toBe(5)
  })

  it("corrects every pair of flipped bits", () => {
    const source = numberToBits(83, 7)
    const encoded = encodeBch(source)
    for (let first = 0; first < 15; first += 1) {
      for (let second = first + 1; second < 15; second += 1) {
        const damaged = [...encoded]
        damaged[first] ^= 1
        damaged[second] ^= 1
        expect(decodeBch(damaged)).toEqual(source)
      }
    }
  })
})
