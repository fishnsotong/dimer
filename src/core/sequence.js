const COMPLEMENTS = {
  A: "T",
  C: "G",
  G: "C",
  T: "A",
  U: "A",
  R: "Y",
  Y: "R",
  S: "S",
  W: "W",
  K: "M",
  M: "K",
  B: "V",
  D: "H",
  H: "D",
  V: "B",
  N: "N",
};

const DNA_ALPHABET = new Set(Object.keys(COMPLEMENTS));

const CODON_TABLE = {
  TTT: "F",
  TTC: "F",
  TTA: "L",
  TTG: "L",
  TCT: "S",
  TCC: "S",
  TCA: "S",
  TCG: "S",
  TAT: "Y",
  TAC: "Y",
  TAA: "*",
  TAG: "*",
  TGT: "C",
  TGC: "C",
  TGA: "*",
  TGG: "W",
  CTT: "L",
  CTC: "L",
  CTA: "L",
  CTG: "L",
  CCT: "P",
  CCC: "P",
  CCA: "P",
  CCG: "P",
  CAT: "H",
  CAC: "H",
  CAA: "Q",
  CAG: "Q",
  CGT: "R",
  CGC: "R",
  CGA: "R",
  CGG: "R",
  ATT: "I",
  ATC: "I",
  ATA: "I",
  ATG: "M",
  ACT: "T",
  ACC: "T",
  ACA: "T",
  ACG: "T",
  AAT: "N",
  AAC: "N",
  AAA: "K",
  AAG: "K",
  AGT: "S",
  AGC: "S",
  AGA: "R",
  AGG: "R",
  GTT: "V",
  GTC: "V",
  GTA: "V",
  GTG: "V",
  GCT: "A",
  GCC: "A",
  GCA: "A",
  GCG: "A",
  GAT: "D",
  GAC: "D",
  GAA: "E",
  GAG: "E",
  GGT: "G",
  GGC: "G",
  GGA: "G",
  GGG: "G",
};

export function normalizeDna(input) {
  const lines = String(input)
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith(">"));
  const compact = lines.join("").replace(/[\s\-_0-9]/g, "").toUpperCase();
  const invalid = [];
  let sequence = "";

  for (const base of compact) {
    if (DNA_ALPHABET.has(base)) {
      sequence += base === "U" ? "T" : base;
    } else {
      invalid.push(base);
    }
  }

  return {
    sequence,
    invalid,
    stats: getSequenceStats(sequence),
  };
}

export function cleanDna(input) {
  const normalized = normalizeDna(input);

  return {
    value: normalized.sequence,
    input: normalized,
    stats: normalized.stats,
  };
}

export function reverseComplement(input) {
  const normalized = normalizeDna(input);
  const value = Array.from(normalized.sequence)
    .reverse()
    .map((base) => COMPLEMENTS[base] || "N")
    .join("");

  return {
    value,
    input: normalized,
    stats: getSequenceStats(value),
  };
}

export function translateDna(input, options = {}) {
  const frame = options.frame || 1;
  const offset = Math.min(Math.max(frame, 1), 3) - 1;
  const normalized = normalizeDna(input);
  const codingSequence = normalized.sequence.slice(offset);
  const codons = [];
  let value = "";

  for (let index = 0; index < codingSequence.length; index += 3) {
    const codon = codingSequence.slice(index, index + 3);
    const aminoAcid = codon.length === 3 ? CODON_TABLE[codon] || "X" : "X";

    codons.push({
      aminoAcid,
      codon,
      index,
    });
    value += aminoAcid;
  }

  return {
    value,
    input: normalized,
    frame: offset + 1,
    codons,
    stats: getProteinStats(value),
  };
}

export function getSequenceStats(sequence) {
  const value = String(sequence).toUpperCase();
  const length = value.length;
  let gcCount = 0;
  let ambiguousCount = 0;

  for (const base of value) {
    if (base === "G" || base === "C") {
      gcCount += 1;
    } else if (base !== "A" && base !== "T") {
      ambiguousCount += 1;
    }
  }

  return {
    length,
    gcCount,
    gcPercent: length === 0 ? 0 : (gcCount / length) * 100,
    ambiguousCount,
  };
}

export function getProteinStats(sequence) {
  const value = String(sequence).toUpperCase();
  const length = value.length;
  let stopCount = 0;
  let unknownCount = 0;

  for (const aminoAcid of value) {
    if (aminoAcid === "*") {
      stopCount += 1;
    } else if (aminoAcid === "X") {
      unknownCount += 1;
    }
  }

  return {
    length,
    stopCount,
    unknownCount,
  };
}
