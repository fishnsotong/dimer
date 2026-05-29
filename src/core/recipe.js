import { reverseComplement, translateDna } from "./sequence.js";

export const operations = {
  "reverse-complement": {
    id: "reverse-complement",
    name: "Reverse complement",
    inputType: "dna",
    outputType: "dna",
    run: reverseComplement,
  },
  translate: {
    id: "translate",
    name: "Translate",
    inputType: "dna",
    outputType: "protein",
    run: translateDna,
  },
};

export const defaultRecipe = ["reverse-complement"];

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
