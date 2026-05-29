import { dnaSummaryReport, orfReport, restrictionMapReport } from "./analysis.js";
import { oligoReport, pcrEdgePrimerReport, vectorPrimerReport, VECTOR_OVERHANGS } from "./primers.js";
import { cleanDna, reverseComplement, translateDna } from "./sequence.js";

const operationDefinitions = [
  {
    id: "clean-dna",
    name: "Clean DNA",
    inputType: "dna",
    outputType: "dna",
    run: cleanDna,
  },
  {
    id: "reverse-complement",
    name: "Reverse complement",
    inputType: "dna",
    outputType: "dna",
    run: reverseComplement,
  },
  {
    id: "translate",
    name: "Translate",
    inputType: "dna",
    outputType: "protein",
    run: translateDna,
  },
  {
    id: "dna-summary",
    name: "DNA summary",
    inputType: "dna",
    outputType: "report",
    run: dnaSummaryReport,
  },
  {
    id: "oligo-report",
    name: "Oligo report",
    inputType: "dna",
    outputType: "report",
    run: oligoReport,
  },
  {
    id: "orf-scan",
    name: "ORF scan",
    inputType: "dna",
    outputType: "report",
    run: orfReport,
  },
  {
    id: "restriction-map",
    name: "Restriction map",
    inputType: "dna",
    outputType: "report",
    run: restrictionMapReport,
  },
  {
    id: "pcr-edge-primers",
    name: "PCR edge primers",
    inputType: "dna",
    outputType: "report",
    run: pcrEdgePrimerReport,
  },
  ...Object.keys(VECTOR_OVERHANGS).map((vectorName) => ({
    id: `vector-${vectorName.toLowerCase()}-primers`,
    name: `${vectorName} primers`,
    inputType: "dna",
    outputType: "report",
    run: vectorPrimerReport(vectorName),
  })),
];

export const operations = Object.fromEntries(
  operationDefinitions.map((operation) => [operation.id, operation]),
);

export const operationOrder = operationDefinitions.map((operation) => operation.id);

export const defaultRecipe = ["reverse-complement"];

export const recipePresets = [
  {
    name: "Clean + reverse complement",
    recipe: ["clean-dna", "reverse-complement"],
  },
  {
    name: "Clean + translate",
    recipe: ["clean-dna", "translate"],
  },
  {
    name: "Sequence audit",
    recipe: ["dna-summary"],
  },
  {
    name: "ORF scan",
    recipe: ["orf-scan"],
  },
  {
    name: "PCR primers",
    recipe: ["pcr-edge-primers"],
  },
  {
    name: "pET28a order",
    recipe: ["vector-pet28a-primers"],
  },
  {
    name: "pCMV order",
    recipe: ["vector-pcmv-primers"],
  },
];

export function runRecipe(input, recipe = defaultRecipe) {
  let dish = {
    type: "dna",
    value: input,
    meta: {},
  };
  const steps = [];

  for (const operationId of recipe) {
    const operation = operations[operationId];

    if (!operation) {
      throw new Error(`Unknown operation: ${operationId}`);
    }

    if (dish.type !== operation.inputType) {
      throw new Error(`${operation.name} expects ${operation.inputType}, received ${dish.type}`);
    }

    const result = operation.run(dish.value);
    dish = {
      type: operation.outputType,
      value: result.value,
      meta: result,
    };
    steps.push({
      operation,
      result,
    });
  }

  return {
    dish,
    steps,
  };
}
