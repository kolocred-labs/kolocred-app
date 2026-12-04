import { describe, expect, it } from "vitest";
import { MAX_NAME_LENGTH, circleFromLink, cleanName, forgetCircle, listCircles, saveCircle, shareLink, type TextStore } from "@/lib/saved-circles";

const ONE = "CCB7D4SH5I7246G3VIZSMXEQ5WNSOFYXLDUWFDRW62DR2W2TSSKII4KB";
const TWO = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

function memory(initial: string | null = null): TextStore & { text: string | null } {
  const store = {
    text: initial,
    getItem: async () => store.text,
    setItem: async (_key: string, value: string) => {
      store.text = value;
    },
  };
  return store;
}

describe("saved circles", () => {
  it("starts empty and lists the newest first", async () => {
    const store = memory();
    expect(await listCircles(store)).toEqual([]);
    await saveCircle(store, ONE, "Market Ajo", 1);
    await saveCircle(store, TWO, "Office", 2);
    expect((await listCircles(store)).map((circle) => circle.name)).toEqual(["Office", "Market Ajo"]);
  });

  it("renames a saved circle without moving it, and keeps the name when given none", async () => {
    const store = memory();
    await saveCircle(store, ONE, "Ajo", 1);
    await saveCircle(store, TWO, "Office", 2);
    await saveCircle(store, ONE, "  Market   Ajo ", 3);
    await saveCircle(store, TWO, "", 4);
    expect(await listCircles(store)).toEqual([
      { address: TWO, name: "Office", addedAt: 2 },
      { address: ONE, name: "Market Ajo", addedAt: 1 },
    ]);
  });

  it("forgets a circle", async () => {
    const store = memory();
    await saveCircle(store, ONE, "Ajo", 1);
    expect(await forgetCircle(store, ONE)).toEqual([]);
  });

  it("refuses an address that is not a contract", async () => {
    await expect(saveCircle(memory(), "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H", "x")).rejects.toThrow(/circle address/);
  });

  it("reads a damaged list as empty and drops damaged items", async () => {
    expect(await listCircles(memory("not json"))).toEqual([]);
    expect(await listCircles(memory('{"a":1}'))).toEqual([]);
    const mixed = JSON.stringify([{ address: ONE, name: "ok", addedAt: 1 }, { address: "bad", name: "x", addedAt: 2 }, null]);
    expect(await listCircles(memory(mixed))).toEqual([{ address: ONE, name: "ok", addedAt: 1 }]);
  });

  it("keeps names to one short line", () => {
    expect(cleanName("a\nb\tc")).toBe("a b c");
    expect(cleanName("x".repeat(100))).toHaveLength(MAX_NAME_LENGTH);
  });
});

describe("share links", () => {
  it("finds the circle in a link or in a pasted address", () => {
    expect(circleFromLink(` ${ONE} `)).toBe(ONE);
    expect(circleFromLink(`https://kolocred.vercel.app/?circle=${ONE}`)).toBe(ONE);
    expect(circleFromLink(`https://kolocred.vercel.app/?x=1&circle=${ONE}#top`)).toBe(ONE);
    expect(circleFromLink("https://kolocred.vercel.app/?circle=CSHORT")).toBeNull();
    expect(circleFromLink("hello")).toBeNull();
  });

  it("builds a link on the web preview's address, or gives the address alone", () => {
    expect(shareLink(ONE, "https://kolocred.vercel.app/?circle=OLD")).toBe(`https://kolocred.vercel.app/?circle=${ONE}`);
    expect(shareLink(ONE, undefined)).toBe(ONE);
    expect(circleFromLink(shareLink(ONE, "https://kolocred.vercel.app"))).toBe(ONE);
  });
});
