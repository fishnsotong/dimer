import { getSequenceStats, normalizeDna, reverseComplement, translateDna } from "./sequence.js";

const RESTRICTION_ENZYMES = [
  ["EcoRI", "GAATTC"],
  ["BamHI", "GGATCC"],
  ["HindIII", "AAGCTT"],
  ["XhoI", "CTCGAG"],
  ["NdeI", "CATATG"],
  ["NcoI", "CCATGG"],
  ["NotI", "GCGGCCGC"],
  ["KpnI", "GGTACC"],
  ["XbaI", "TCTAGA"],
  ["SpeI", "ACTAGT"],
  ["SalI", "GTCGAC"],
  ["BsaI", "GGTCTC"],
  ["BsmBI", "CGTCTC"],
  ["BbsI", "GAAGAC"],
];

export function dnaSummaryReport(input) {
  const normalized = normalizeDna(input);
  const stats = normalized.stats;
  const first = normalized.sequence.slice(0, 60);
  const last = normalized.sequence.slice(-60);
  const invalid = normalized.invalid.length
    ? Array.from(new Set(normalized.invalid)).slice(0, 12).join(" ")
    : "none";

  return {
    value: [
      "DNA summary",
      `Length: ${stats.length} bp`,
      `GC: ${stats.gcPercent.toFixed(1)}%`,
      `Ambiguous bases: ${stats.ambiguousCount}`,
      `Unsupported characters ignored: ${invalid}`,
      "",
      `First 60 bp: ${first || "(empty)"}`,
      `Last 60 bp: ${last || "(empty)"}`,
    ].join("\n"),
    input: normalized,
  };
}

function findAllSites(sequence, motif) {
  const sites = [];
  let index = sequence.indexOf(motif);

  while (index !== -1) {
    sites.push(index + 1);
    index = sequence.indexOf(motif, index + 1);
  }

  return sites;
}

export function restrictionMapReport(input) {
  const normalized = normalizeDna(input);
  const found = [];
  const absent = [];

  for (const [name, motif] of RESTRICTION_ENZYMES) {
    const sites = findAllSites(normalized.sequence, motif);

    if (sites.length > 0) {
      found.push(`${name} (${motif}): ${sites.join(", ")}`);
    } else {
      absent.push(name);
    }
  }

  return {
    value: [
      "Restriction map",
      `Template length: ${normalized.sequence.length} bp`,
      "",
      "Found sites",
      ...(found.length ? found : ["none in this enzyme panel"]),
      "",
      "Absent from panel",
      absent.join(", ") || "none",
    ].join("\n"),
    input: normalized,
  };
}

function frameOrfs(dna, frame, strand) {
  const sequence = dna.slice(frame);
  const orfs = [];
  let start = null;

  for (let index = 0; index + 3 <= sequence.length; index += 3) {
    const codon = sequence.slice(index, index + 3);
    const isStop = codon === "TAA" || codon === "TAG" || codon === "TGA";

    if (codon === "ATG" && start === null) {
      start = index;
    }

    if (isStop && start !== null) {
      const dnaStart = frame + start + 1;
      const dnaEnd = frame + index + 3;
      const aaLength = (index - start) / 3;

      orfs.push({
        aaLength,
        dnaEnd,
        dnaStart,
        strand,
      });
      start = null;
    }
  }

  return orfs;
}

export function orfReport(input) {
  const normalized = normalizeDna(input);
  const forward = normalized.sequence;
  const reverse = reverseComplement(forward).value;
  const orfs = [];

  for (let frame = 0; frame < 3; frame += 1) {
    orfs.push(...frameOrfs(forward, frame, `+${frame + 1}`));
    orfs.push(...frameOrfs(reverse, frame, `-${frame + 1}`));
  }

  const topOrfs = orfs
    .sort((a, b) => b.aaLength - a.aaLength)
    .slice(0, 8)
    .map((orf) => `${orf.strand}: ${orf.aaLength} aa, ${orf.dnaStart}-${orf.dnaEnd} bp`);

  const framePreview = [
    `+1 ${translateDna(forward, { frame: 1 }).value.slice(0, 80) || "(empty)"}`,
    `+2 ${translateDna(forward, { frame: 2 }).value.slice(0, 80) || "(empty)"}`,
    `+3 ${translateDna(forward, { frame: 3 }).value.slice(0, 80) || "(empty)"}`,
    `-1 ${translateDna(reverse, { frame: 1 }).value.slice(0, 80) || "(empty)"}`,
    `-2 ${translateDna(reverse, { frame: 2 }).value.slice(0, 80) || "(empty)"}`,
    `-3 ${translateDna(reverse, { frame: 3 }).value.slice(0, 80) || "(empty)"}`,
  ];

  return {
    value: [
      "ORF scan",
      `Template length: ${normalized.sequence.length} bp`,
      "",
      "Longest start-to-stop ORFs",
      ...(topOrfs.length ? topOrfs : ["none found"]),
      "",
      "Frame previews",
      ...framePreview,
    ].join("\n"),
    input: normalized,
  };
}

export function reportStats(report) {
  const value = String(report);
  const lines = value.length === 0 ? 0 : value.split(/\r?\n/).length;
  const sections = value.split(/\n\n+/).filter(Boolean).length;

  return {
    chars: value.length,
    lines,
    sections,
  };
}
