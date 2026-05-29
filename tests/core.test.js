import assert from "node:assert/strict";

import { dnaSummaryReport, orfReport, restrictionMapReport } from "../src/core/analysis.js";
import { meltingTemperature, pcrEdgePrimerReport, vectorPrimerReport } from "../src/core/primers.js";
import { operations, recipePresets, runRecipe } from "../src/core/recipe.js";
import { cleanDna, normalizeDna, reverseComplement, translateDna } from "../src/core/sequence.js";

const normalized = normalizeDna(`>example
atgc-12
nnx`);

assert.equal(normalized.sequence, "ATGCNN");
assert.deepEqual(normalized.invalid, ["X"]);
assert.equal(normalized.stats.length, 6);
assert.equal(normalized.stats.gcCount, 2);
assert.equal(normalized.stats.ambiguousCount, 2);

assert.equal(cleanDna(">x\natgc-12nn").value, "ATGCNN");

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

const summary = dnaSummaryReport(">x\nATGC");
assert.match(summary.value, /Length: 4 bp/);

const restrictionMap = restrictionMapReport("AAAGAATTCTTTGGATCC");
assert.match(restrictionMap.value, /EcoRI \(GAATTC\): 4/);
assert.match(restrictionMap.value, /BamHI \(GGATCC\): 13/);

const orfs = orfReport("CCCATGAAATAGGGG");
assert.match(orfs.value, /\+1: 2 aa, 4-12 bp/);

assert.equal(meltingTemperature("ATGCATGCATGCATGCATGC").toFixed(1), "68.3");

const pcrReport = pcrEdgePrimerReport("ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG");
assert.match(pcrReport.value, /PCR edge primers/);
assert.match(pcrReport.value, /Forward primer/);
assert.match(pcrReport.value, /Reverse primer/);

const pet28aReport = vectorPrimerReport("pET28a")("ATGGCCATTGTAATGGGCCGCTGAAAGGGTGCCCGATAG");
assert.match(pet28aReport.value, />insert_pET28a_f/);
assert.match(pet28aReport.value, /CCGCGCGGCAGCCAT/);

assert.ok(operations["pcr-edge-primers"]);
assert.ok(recipePresets.some((preset) => preset.name === "PCR primers"));

console.log("core tests passed");
