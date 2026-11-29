import type { PsychedelicPiece } from "./psychedelic";

/**
 * Long-form copy for the in-world object dossier.
 *
 * Kept separate from the product records so the store's commerce data stays
 * honest: these are concept notes for the supplied artwork, not production
 * claims. The garment copy deliberately repeats that final specs are pending.
 */
export type PsychedelicDossier = {
  concept: string;
  artwork: string;
  garment: string;
  world: string;
};

const dossiers: Record<string, PsychedelicDossier> = {
  "mind-01": {
    concept:
      "Five minutes in my head, five hours outside. An hourglass that runs both ways, with two selves on either side of the glass. Time is the one thing this room refuses to measure properly.",
    artwork:
      "A full-colour DTG back print reproduced from the supplied plate: an ornate hourglass, two portraits and a field of orange signal. The back carries the whole thought; the chest mark keeps the front quiet.",
    garment:
      "Heavyweight cotton fleece in a relaxed pullover fit with ribbed cuffs and hem. Shown here as a concept 3D study — final specification and measurements are still to be confirmed with the production sample.",
    world:
      "THE HOURGLASS — where minutes lose their edges. Acid green, lighter red and pale petrol blue. Enter when the clock stops making sense.",
  },
  "mind-02": {
    concept:
      "The loop that never quite ends. Same gesture, same scroll, same small promise that the next one will be different. A self-portrait of the feed, worn on the back.",
    artwork:
      "A dense, repeating back plate in bloom pink, deep violet and bone. The repetition is the point: every pass through the image finds another small detail, and the chest mark keeps the front deliberately plain.",
    garment:
      "Heavyweight cotton fleece, relaxed drop-shoulder fit, ribbed cuffs and hem. The preview garment is an illustration of the intended silhouette; production measurements are pending.",
    world:
      "THE LOOP CORRIDOR — where every scroll returns. Bloom pink, deep violet and bone. The room keeps handing you the same door.",
  },
  "mind-03": {
    concept:
      "Still becoming something. A rough cut of a person surrounded by every version of themselves on screen. The edit is never finished, and that is the point.",
    artwork:
      "A full-colour DTG back print reproduced from the supplied plate: a wall of television screens, a figure mid-transformation and a rippling floor. The standard CREW chest mark anchors the front.",
    garment:
      "Heavyweight cotton fleece in a relaxed pullover fit. This is a concept garment study from the supplied collection; final fabric, fit and measurements are to be confirmed.",
    world:
      "THE BECOMING ROOM — where nothing is finished. Bloom pink, lighter red and pale petrol blue. Every version is a draft.",
  },
  "mind-04": {
    concept:
      "Reality is loud. Music takes you somewhere else. A room built from static, signal and the volume knob, for the moments when the only way to hear yourself is to turn everything else up.",
    artwork:
      "A cold, ecstatic back plate in electric blue, deep indigo and night. The waveform runs edge to edge so the print changes shape with the garment. The chest mark is the only anchor.",
    garment:
      "Heavyweight cotton fleece, relaxed fit, ribbed cuffs and hem. Shown as a concept 3D garment study — final production specification is pending.",
    world:
      "THE SIGNAL SEA — where static turns into colour. Electric blue, deep indigo and night. Tune out to tune in.",
  },
  "mind-05": {
    concept:
      "One brain. A hundred unfinished thoughts. A hundred open tabs, a loading bar and a head full of windows that never quite close. This is attention in the wild.",
    artwork:
      "A full-colour DTG back print reproduced from the supplied plate: a stack of browser windows, a glassy loading bar and a classical head in red glasses. The chest mark stays standard so the back can carry the noise.",
    garment:
      "Heavyweight cotton fleece in a relaxed pullover fit with ribbed cuffs and hem. Preview imagery is a concept garment study; final fabric and measurements are still to be confirmed.",
    world:
      "THE OPEN TABS — where every thought stays loading. Acid green, lighter red and pale sky blue. Close what you can.",
  },
};

export function dossierFor(piece: PsychedelicPiece): PsychedelicDossier {
  return (
    dossiers[piece.id] ?? {
      concept: `${piece.lore} ${piece.line}`,
      artwork:
        "Full-colour DTG back print reproduced from the supplied concept plate. The standard CREW chest mark anchors the front.",
      garment:
        "Heavyweight cotton fleece in a relaxed pullover fit. Preview imagery is a concept garment study; final specification is pending.",
      world: `${piece.world.name} — ${piece.world.realm}. ${piece.world.palette.map((colour) => colour).join(", ")}.`,
    }
  );
}
