export function parseFps(input) {
  const raw = String(input).trim();
  const match = /^(\d{1,7})(?:\/(\d{1,7})|\.(\d{1,6}))?$/.exec(raw);
  if (!match) throw new RangeError("Use a positive frame rate such as 24, 29.97, or 30000/1001.");
  const den = match[2] ? Number(match[2]) : match[3] ? 10 ** match[3].length : 1;
  const num = match[3] ? Number(match[1]) * den + Number(match[3]) : Number(match[1]);
  if (!den) throw new RangeError("The FPS denominator cannot be zero.");
  if (num < den || num / den > 240) throw new RangeError("Frame rate must be between 1 and 240 FPS.");
  return { num, den, nominal: Math.round(num / den) };
}

function parseFrame(input) {
  const raw = String(input).trim();
  if (!/^\d{1,9}$/.test(raw)) throw new RangeError("Use a whole frame number from 0 to 999,999,999.");
  return Number(raw);
}

function parseField(field, parse, value) {
  try {
    return parse(value);
  } catch (error) {
    if (error instanceof RangeError) error.field = field;
    throw error;
  }
}

export function frameWindow(fps, start, end) {
  const { num, den, nominal } = parseField("fps", parseFps, fps);
  const first = parseField("start", parseFrame, start);
  const last = parseField("end", parseFrame, end);
  if (last < first) {
    const error = new RangeError("End frame must be at or after the start frame.");
    error.field = "end";
    throw error;
  }
  const frames = last - first;
  const nominalSeconds = Math.floor(frames / nominal);
  const parts = [
    Math.floor(nominalSeconds / 3600),
    Math.floor(nominalSeconds / 60) % 60,
    nominalSeconds % 60,
    frames % nominal,
  ];
  return {
    frames,
    seconds: frames * (den / num),
    nonDropFrame: parts.map((v, i) => String(v).padStart(i === 3 && nominal > 100 ? 3 : 2, "0")).join(":")
  };
}
