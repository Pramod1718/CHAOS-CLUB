import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStorage, getAvailableStorage } from "./storage.js";

test("memory storage supports get, set, remove and clear", () => {
  const storage = createMemoryStorage();
  assert.equal(storage.getItem("progress"), null);
  storage.setItem("progress", 42);
  assert.equal(storage.getItem("progress"), "42");
  storage.removeItem("progress");
  assert.equal(storage.getItem("progress"), null);
  storage.setItem("daily", "done");
  storage.clear();
  assert.equal(storage.getItem("daily"), null);
});

test("uses browser storage when it is accessible", () => {
  const storage = createMemoryStorage();
  assert.equal(getAvailableStorage(() => storage), storage);
});

test("falls back when accessing browser storage throws", () => {
  const storage = getAvailableStorage(() => { throw new Error("blocked"); });
  storage.setItem("progress", "saved for this session");
  assert.equal(storage.getItem("progress"), "saved for this session");
});

test("falls back when storage is unavailable or unusable", () => {
  const storage = getAvailableStorage(() => null);
  storage.setItem("daily", "available");
  assert.equal(storage.getItem("daily"), "available");
  const broken = getAvailableStorage(() => ({ getItem() { throw new Error("blocked"); }, setItem() {} }));
  assert.equal(broken.getItem("daily"), null);
});
