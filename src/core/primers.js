import { getSequenceStats, normalizeDna, reverseComplement } from "./sequence.js";

export const VECTOR_OVERHANGS = {
  pACYC: {
    forward: "ccagagcggatcagga",
    reverse: "ccaattgagatctgccatatg",
  },
  MBP: {
    forward: "gtattttcagggcgcccat",
    reverse: "ccaattgagatctgccatatg",
  },
  pCMV: {
    forward: "ccgtcagagccacc",
    reverse: "gatccgctctggcc",
  },
  pPICalpha: {
    forward: "gctgaagctgaaggtaccgga",
    reverse: "ctgccggcggccgccga",
  },
  HMT: {
    forward: "gtacttccaatccaat",
    reverse: "gttatccacttccaat",
  },
  pET28a: {
    forward: "ccgcgcggcagccat",
    reverse: "ggtggtggtgctcgag",
  },
  pET28n2: {
    forward: "cagcagcggctcagga",
    reverse: "ctcgaattcggatccaag",
  },
};

export function meltingTemperature(sequence, mismatches = 0) {
  const normalized = normalizeDna(sequence);
  const length = normalized.sequence.length;

  if (length === 0) {
    return 0;
  }

  const mismatchPenalty = (mismatches * 100) / length;
  return 81.5 + 0.41 * normalized.stats.gcPercent - 675 / length - mismatchPenalty;
}

function formatTemperature(value) {
  return `${value.toFixed(1)} C`;
}

function formatGc(sequence) {
  return `${getSequenceStats(sequence).gcPercent.toFixed(1)}%`;
}

function longestHomopolymer(sequence) {
  let longest = 0;
  let current = 0;
  let previous = "";

  for (const base of sequence) {
    current = base === previous ? current + 1 : 1;
    previous = base;
    longest = Math.max(longest, current);
  }

  return longest;
}

function gcClampPenalty(sequence) {
  const tail = sequence.slice(-5);
  const gcCount = Array.from(tail).filter((base) => base === "G" || base === "C").length;

  if (gcCount >= 1 && gcCount <= 3) {
    return 0;
  }

  return 6;
}

function scorePrimer(sequence, targetTm = 62) {
  const stats = getSequenceStats(sequence);
  const tm = meltingTemperature(sequence);
  const gcPenalty =
    stats.gcPercent < 40 ? 40 - stats.gcPercent : stats.gcPercent > 60 ? stats.gcPercent - 60 : 0;
  const repeatPenalty = Math.max(0, longestHomopolymer(sequence) - 4) * 5;
  const ambiguousPenalty = stats.ambiguousCount * 10;

  return Math.abs(tm - targetTm) * 2 + gcPenalty + repeatPenalty + ambiguousPenalty + gcClampPenalty(sequence);
}

export function pickEdgePrimer(input, side, options = {}) {
  const normalized = normalizeDna(input);
  const sequence =
    side === "reverse" ? reverseComplement(normalized.sequence).value : normalized.sequence;
  const minLength = Math.min(options.minLength || 18, sequence.length);
  const maxLength = Math.min(options.maxLength || 32, sequence.length);

  if (sequence.length === 0) {
    return null;
  }

  let best = null;

  for (let length = minLength; length <= maxLength; length += 1) {
    const primer = sequence.slice(0, length);
    const score = scorePrimer(primer, options.targetTm || 62);

    if (!best || score < best.score) {
      best = {
        gcPercent: getSequenceStats(primer).gcPercent,
        length,
        score,
        sequence: primer,
        tm: meltingTemperature(primer),
      };
    }
  }

  return best;
}

function primerLines(label, primer) {
  if (!primer) {
    return [`${label}: no candidate`];
  }

  return [
    `${label}: ${primer.sequence}`,
    `  length: ${primer.length} nt`,
    `  GC: ${primer.gcPercent.toFixed(1)}%`,
    `  Tm: ${formatTemperature(primer.tm)}`,
  ];
}

export function oligoReport(input) {
  const normalized = normalizeDna(input);
  const value = normalized.sequence;
  const stats = normalized.stats;

  return {
    value: [
      "Oligo report",
      `Length: ${stats.length} nt`,
      `GC: ${stats.gcPercent.toFixed(1)}%`,
      `Tm: ${formatTemperature(meltingTemperature(value))}`,
      `Ambiguous bases: ${stats.ambiguousCount}`,
      "",
      "Forward",
      value || "(empty)",
      "",
      "Reverse complement",
      reverseComplement(value).value || "(empty)",
    ].join("\n"),
    input: normalized,
  };
}

export function pcrEdgePrimerReport(input) {
  const normalized = normalizeDna(input);
  const forward = pickEdgePrimer(normalized.sequence, "forward");
  const reverse = pickEdgePrimer(normalized.sequence, "reverse");

  return {
    value: [
      "PCR edge primers",
      `Template length: ${normalized.sequence.length} bp`,
      `Template GC: ${normalized.stats.gcPercent.toFixed(1)}%`,
      "",
      ...primerLines("Forward primer", forward),
      "",
      ...primerLines("Reverse primer", reverse),
      "",
      `Amplicon: ${normalized.sequence.length} bp`,
    ].join("\n"),
    input: normalized,
    primers: {
      forward,
      reverse,
    },
  };
}

export function vectorPrimerReport(vectorName) {
  return function runVectorPrimerReport(input) {
    const normalized = normalizeDna(input);
    const forward = pickEdgePrimer(normalized.sequence, "forward");
    const reverse = pickEdgePrimer(normalized.sequence, "reverse");
    const overhangs = VECTOR_OVERHANGS[vectorName];
    const forwardTail = overhangs.forward.toUpperCase();
    const reverseTail = overhangs.reverse.toUpperCase();
    const forwardOrder = forward ? `${forwardTail}${forward.sequence}` : forwardTail;
    const reverseOrder = reverse ? `${reverseTail}${reverse.sequence}` : reverseTail;

    return {
      value: [
        `${vectorName} cloning primers`,
        `Template length: ${normalized.sequence.length} bp`,
        "",
        ...primerLines("Forward annealing region", forward),
        `  vector tail: ${forwardTail}`,
        `  final oligo length: ${forwardOrder.length} nt`,
        "",
        ...primerLines("Reverse annealing region", reverse),
        `  vector tail: ${reverseTail}`,
        `  final oligo length: ${reverseOrder.length} nt`,
        "",
        "IDT order",
        `>insert_${vectorName}_f`,
        forwardOrder,
        `>insert_${vectorName}_r`,
        reverseOrder,
      ].join("\n"),
      input: normalized,
      primers: {
        forward,
        reverse,
      },
      vector: vectorName,
    };
  };
}
