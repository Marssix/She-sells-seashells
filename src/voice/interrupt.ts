/**
 * Keskeytyksen tunnistus (vaihe 2c): myyjä keskeyttää ostajan puhumalla päälle kuuluvalla äänellä.
 * Vain palat, joiden äänenvoimakkuus ylittää rajan, lasketaan: kaiuttimista mikrofoniin vuotava ostajan ääni
 * ja taustakohina ovat tyypillisesti hiljaisempia kuin suoraan mikrofoniin puhuttu ääni.
 */

/** Kuuluvaa puhetta tarvitaan näin paljon ennen kuin ostaja keskeytetään. Pidempi kuin yskäisy tai "mm". */
export const INTERRUPT_AFTER_S = 0.6;
/** Äänenvoimakkuuden raja (RMS, 16-bittinen PCM), noin −35 dBFS. */
export const INTERRUPT_MIN_RMS = 600;

const BYTES_PER_SECOND_48K_STEREO = 48_000 * 2 * 2;

/** Palan äänenvoimakkuus (RMS) 16-bittisille little-endian-näytteille. */
export function rms16(pcm: Buffer): number {
  const samples = Math.floor(pcm.length / 2);
  if (samples === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const v = pcm.readInt16LE(i * 2);
    sum += v * v;
  }
  return Math.sqrt(sum / samples);
}

export class InterruptDetector {
  private loudBytes = 0;
  private fired = false;

  constructor(
    private readonly afterS = INTERRUPT_AFTER_S,
    private readonly minRms = INTERRUPT_MIN_RMS,
    private readonly bytesPerSecond = BYTES_PER_SECOND_48K_STEREO,
  ) {}

  /** Palauttaa true täsmälleen kerran: kun kuuluvaa puhetta on kertynyt tarpeeksi. */
  feed(chunk: Buffer): boolean {
    if (this.fired) return false;
    if (rms16(chunk) >= this.minRms) this.loudBytes += chunk.length;
    if (this.loudBytes < this.afterS * this.bytesPerSecond) return false;
    this.fired = true;
    return true;
  }

  get triggered(): boolean {
    return this.fired;
  }
}
