import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unzipSync } from "node:zlib";
import { crc32, zipTextFiles } from "./zip-store.ts";

describe("zip-store", () => {
  it("crc32 of 123456789 matches zlib", () => {
    assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
  });

  it("builds a zip with a PK signature and the file name", () => {
    const bytes = zipTextFiles([{ path: "hello.txt", content: "hi" }]);
    assert.equal(bytes[0], 0x50);
    assert.equal(bytes[1], 0x4b);
    const asText = Buffer.from(bytes).toString("latin1");
    assert.ok(asText.includes("hello.txt"));
    assert.ok(asText.includes("PK"));
    // STORE payload sits after the local header + name
    const name = "hello.txt";
    const header = 30 + name.length;
    assert.equal(Buffer.from(bytes.subarray(header, header + 2)).toString(), "hi");
    void unzipSync;
  });
});
