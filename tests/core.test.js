import assert from "node:assert/strict";

import { runRecipe } from "../src/core/recipe.js";
import { normalizeDna, reverseComplement, translateDna } from "../src/core/sequence.js";

const normalized = normalizeDna(`>example
atgc-12
nnx`);

assert.equal(normalized.sequence, "ATGCNN");
assert.deepEqual(normalized.invalid, ["X"]);
assert.equal(normalized.stats.length, 6);
assert.equal(normalized.stats.gcCount, 2);
assert.equal(normalized.stats.ambiguousCount, 2);

const rc = reverseComplement("ATGCRYSWKMBDHVN");
assert.equal(rc.value, "NBDHVKMWSRYGCAT");

const recipe = runRecipe("ATGC");
assert.equal(recipe.dish.type, "dna");
assert.equal(recipe.dish.value, "GCAT");
assert.equal(recipe.steps.length, 1);
assert.equal(recipe.steps[0].operation.id, "reverse-complement");

const translation = translateDna("ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG");
assert.equal(translation.value, "MAIVMGR*KGAR*");
assert.equal(translation.stats.length, 13);
assert.equal(translation.stats.stopCount, 2);
assert.equal(translation.stats.unknownCount, 0);

const ambiguousTranslation = runRecipe("ATGCNNX", ["translate"]);
assert.equal(ambiguousTranslation.dish.type, "protein");
assert.equal(ambiguousTranslation.dish.value, "MX");
assert.equal(ambiguousTranslation.steps[0].result.input.invalid.length, 1);

const chainedRecipe = runRecipe("ATG", ["reverse-complement", "translate"]);
assert.equal(chainedRecipe.dish.type, "protein");
assert.equal(chainedRecipe.dish.value, "H");

assert.throws(
  () => runRecipe("ATG", ["translate", "reverse-complement"]),
  /expects dna, received protein/,
);

console.log("core tests passed");
