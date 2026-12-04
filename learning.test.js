import test from "node:test";
import assert from "node:assert/strict";
import { gameExamples } from "./learning.js";

test("outcome rewards are discounted by distance to the result", () => {
  const examples = gameExamples([{ board: "a" }, { board: "b" }, { board: "c" }], "w");
  assert.equal(examples[0].target, 0.995 ** 2);
  assert.equal(examples[1].target, 0.995);
  assert.equal(examples[2].target, 1);
});

test("black wins receive black-favoring targets and draws remain neutral", () => {
  const samples = [{ board: "a" }, { board: "b" }];
  assert.deepEqual(gameExamples(samples, "b").map((example) => example.target), [-0.995, -1]);
  assert.deepEqual(gameExamples(samples, null).map((example) => example.target), [0, 0]);
});
