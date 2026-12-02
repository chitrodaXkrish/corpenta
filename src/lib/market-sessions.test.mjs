import test from "node:test";
import assert from "node:assert/strict";
import {isSessionOpen} from "./market-sessions.mjs";

const sydney={open:22,close:7};

test("Sydney session stays open across midnight and closes after its window",()=>{
  assert.equal(isSessionOpen(sydney,23),true);
  assert.equal(isSessionOpen(sydney,3),true);
  assert.equal(isSessionOpen(sydney,12),false);
});
