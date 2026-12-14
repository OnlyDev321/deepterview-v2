// Zero-dependency pure-TypeScript WebM (EBML/Matroska) seekability fixer.
// Patches Chrome MediaRecorder WebM blobs (which omit Duration, SeekHead, and Cues
// and use unknown Segment/Cluster sizes) without re-encoding media frames.

const ID_EBML = 0x1a45dfa3;
const ID_SEGMENT = 0x18538067;
const ID_SEEK_HEAD = 0x114d9b74;
const ID_SEEK = 0x4dbb;
const ID_SEEK_ID = 0x53ab;
const ID_SEEK_POSITION = 0x53ac;
const ID_INFO = 0x1549a966;
const ID_TIMECODE_SCALE = 0x2ad7b1;
const ID_DURATION = 0x4489;
const ID_TRACKS = 0x1654ae6b;
const ID_TRACK_ENTRY = 0xae;
const ID_TRACK_NUMBER = 0xd7;
const ID_TRACK_TYPE = 0x83;
const ID_CLUSTER = 0x1f43b675;
const ID_TIMECODE = 0xe7;
const ID_SIMPLE_BLOCK = 0xa3;
const ID_BLOCK_GROUP = 0xa0;
const ID_BLOCK = 0xa1;
const ID_BLOCK_DURATION = 0x9b;
const ID_REFERENCE_BLOCK = 0xfb;
const ID_CUES = 0x1c53bb6b;
const ID_CUE_POINT = 0xbb;
const ID_CUE_TIME = 0xb3;
const ID_CUE_TRACK_POSITIONS = 0xb7;
const ID_CUE_TRACK = 0xf7;
const ID_CUE_CLUSTER_POSITION = 0xf1;
const ID_TAGS = 0x1254c367;
const ID_CHAPTERS = 0x1043a770;
const ID_ATTACHMENTS = 0x1941a469;
const ID_VOID = 0xec;

const DEFAULT_TIMECODE_SCALE_NS = 1_000_000;
const TRACK_TYPE_VIDEO = 1;
const DEFAULT_FRAME_DURATION_MS = 42;
const MIN_WEBM_BYTES = 32;

const SEGMENT_BOUNDARY_IDS = new Set<number>([
  ID_EBML,
  ID_SEGMENT,
  ID_SEEK_HEAD,
  ID_INFO,
  ID_TRACKS,
  ID_CLUSTER,
  ID_CUES,
  ID_TAGS,
  ID_CHAPTERS,
  ID_ATTACHMENTS,
]);

// Max known VINT data size for lengths 1..8 bytes (all-1s bit pattern is reserved for unknown size)
const VINT_MAX_KNOWN: readonly bigint[] = [
  (1n << 7n) - 2n,
  (1n << 14n) - 2n,
  (1n << 21n) - 2n,
  (1n << 28n) - 2n,
  (1n << 35n) - 2n,
  (1n << 42n) - 2n,
  (1n << 49n) - 2n,
  (1n << 56n) - 2n,
];

type ByteArray = Uint8Array<ArrayBuffer>;

export interface ReadVintResult {
  value: number;
  length: number;
  isUnknown: boolean;
}

export interface ElementHeader {
  id: number;
  start: number;
  headerLength: number;
  dataStart: number;
  dataSize: number;
  isUnknown: boolean;
}

export interface FixWebmSeekableOptions {
  forceRebuild?: boolean;
}

interface ParsedInfo {
  timecodeScale: number;
  existingDuration: number | null;
  preservedChildren: ByteArray[];
}

interface ParsedTrackInfo {
  trackNumber: number;
  hasVideoTrack: boolean;
}

interface ParsedBlockHeader {
  trackNumber: number;
  relativeTimecode: number;
  flags: number;
}

interface ParsedCluster {
  start: number;
  dataStart: number;
  end: number;
  isUnknownSize: boolean;
  wasTruncated: boolean;
  timecode: number;
  maxTimestampTicks: number;
  maxBlockEndTicks: number;
  firstKeyframeRelTsByTrack: Map<number, number>;
}

interface ParsedCueEntry {
  timecode: number;
  trackNumber: number;
  clusterPosition: number;
}

interface EmittedSliceGroup {
  parts: ByteArray[];
  byteLength: number;
}

interface SeekEntry {
  id: number;
  position: number;
}

export function readElementId(
  bytes: Uint8Array,
  offset: number,
  limit = bytes.byteLength,
): { id: number; length: number } | null {
  if (offset < 0 || offset >= limit) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let length = 0;
  if ((first & 0x80) !== 0) length = 1;
  else if ((first & 0x40) !== 0) length = 2;
  else if ((first & 0x20) !== 0) length = 3;
  else if ((first & 0x10) !== 0) length = 4;
  else return null;

  if (offset + length > limit) return null;

  let id = 0;
  for (let i = 0; i < length; i++) {
    id = id * 256 + bytes[offset + i];
  }
  return { id, length };
}

export function readVintSize(
  bytes: Uint8Array,
  offset: number,
  limit = bytes.byteLength,
): ReadVintResult | null {
  if (offset < 0 || offset >= limit) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let leadingZeros = 0;
  let mask = 0x80;
  while (leadingZeros < 8 && (first & mask) === 0) {
    mask >>= 1;
    leadingZeros++;
  }
  const length = leadingZeros + 1;
  if (length > 8 || mask === 0 || offset + length > limit) return null;

  const dataMask = mask - 1;
  const firstData = first & dataMask;
  let allOnes = firstData === dataMask;
  let value = firstData;

  for (let i = 1; i < length; i++) {
    const b = bytes[offset + i];
    if (b !== 0xff) {
      allOnes = false;
    }
    value = value * 256 + b;
  }

  return {
    value: allOnes ? -1 : value,
    length,
    isUnknown: allOnes,
  };
}

export function readElementHeader(
  bytes: Uint8Array,
  offset: number,
  limit = bytes.byteLength,
): ElementHeader | null {
  const idRes = readElementId(bytes, offset, limit);
  if (!idRes) return null;
  const sizeRes = readVintSize(bytes, offset + idRes.length, limit);
  if (!sizeRes) return null;

  const headerLength = idRes.length + sizeRes.length;
  return {
    id: idRes.id,
    start: offset,
    headerLength,
    dataStart: offset + headerLength,
    dataSize: sizeRes.value,
    isUnknown: sizeRes.isUnknown,
  };
}

export function encodeElementId(id: number): ByteArray {
  if (id <= 0xff) {
    return new Uint8Array([id]);
  }
  if (id <= 0xffff) {
    return new Uint8Array([(id >>> 8) & 0xff, id & 0xff]);
  }
  if (id <= 0xffffff) {
    return new Uint8Array([(id >>> 16) & 0xff, (id >>> 8) & 0xff, id & 0xff]);
  }
  return new Uint8Array([
    (id >>> 24) & 0xff,
    (id >>> 16) & 0xff,
    (id >>> 8) & 0xff,
    id & 0xff,
  ]);
}

export function encodeVintSize(size: number): ByteArray {
  if (!Number.isFinite(size) || size < 0) {
    throw new RangeError(`Invalid EBML VINT size: ${size}`);
  }
  const big = BigInt(Math.floor(size));
  if (big > VINT_MAX_KNOWN[7]) {
    throw new RangeError(`EBML VINT size overflow: ${size}`);
  }

  let length = 8;
  for (let i = 0; i < VINT_MAX_KNOWN.length; i++) {
    if (big <= VINT_MAX_KNOWN[i]) {
      length = i + 1;
      break;
    }
  }

  const out = new Uint8Array(length);
  let remaining = big;
  for (let i = length - 1; i >= 0; i--) {
    out[i] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  out[0] |= 0x80 >> (length - 1);
  return out;
}

export function encodeFixed8ByteVint(size: number): ByteArray {
  if (!Number.isFinite(size) || size < 0) {
    throw new RangeError(`Invalid EBML 8-byte VINT size: ${size}`);
  }
  const big = BigInt(Math.floor(size));
  if (big > VINT_MAX_KNOWN[7]) {
    throw new RangeError(`EBML 8-byte VINT overflow: ${size}`);
  }

  const out = new Uint8Array(8);
  let remaining = big;
  for (let i = 7; i >= 1; i--) {
    out[i] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  out[0] = 0x01;
  return out;
}

export function encodeUint(value: number): ByteArray {
  if (!Number.isFinite(value) || value <= 0) {
    return new Uint8Array([0]);
  }
  let remaining = BigInt(Math.floor(value));
  const bytes: number[] = [];
  while (remaining > 0n) {
    bytes.push(Number(remaining & 0xffn));
    remaining >>= 8n;
  }
  bytes.reverse();
  return new Uint8Array(bytes);
}

export function encodeFloat64(value: number): ByteArray {
  const out = new Uint8Array(8);
  const view = new DataView(out.buffer);
  view.setFloat64(0, value, false);
  return out;
}

function concatBytes(chunks: readonly Uint8Array[]): ByteArray {
  let total = 0;
  for (const chunk of chunks) {
    total += chunk.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function buildElement(id: number, payload: Uint8Array): ByteArray {
  return concatBytes([
    encodeElementId(id),
    encodeVintSize(payload.byteLength),
    payload,
  ]);
}

function readUint(bytes: Uint8Array, offset: number, length: number): number {
  if (length <= 0 || offset + length > bytes.byteLength) return 0;
  let value = 0;
  for (let i = 0; i < length; i++) {
    value = value * 256 + bytes[offset + i];
  }
  return value;
}

function readFloat(
  bytes: Uint8Array,
  offset: number,
  length: number,
): number | null {
  if (offset + length > bytes.byteLength) return null;
  if (length === 0) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, length);
  if (length === 4) return view.getFloat32(0, false);
  if (length === 8) return view.getFloat64(0, false);
  return null;
}

function isValidDuration(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

function isLikelyWebmType(mimeType: string): boolean {
  const normalized = mimeType.trim().toLowerCase();
  return normalized.length === 0 || normalized.includes("webm");
}

function locateSegment(bytes: ByteArray): {
  ebmlHeaderBytes: ByteArray;
  segmentDataStart: number;
  segmentDataEnd: number;
} | null {
  if (bytes.byteLength < MIN_WEBM_BYTES) return null;
  const ebmlHeader = readElementHeader(bytes, 0);
  if (!ebmlHeader || ebmlHeader.id !== ID_EBML || ebmlHeader.isUnknown) {
    return null;
  }

  const ebmlEnd = ebmlHeader.dataStart + ebmlHeader.dataSize;
  if (ebmlEnd > bytes.byteLength) return null;

  let pos = ebmlEnd;
  while (pos < bytes.byteLength) {
    const header = readElementHeader(bytes, pos);
    if (!header) return null;
    if (header.id === ID_SEGMENT) {
      const segmentDataStart = header.dataStart;
      const segmentDataEnd = header.isUnknown
        ? bytes.byteLength
        : Math.min(bytes.byteLength, segmentDataStart + header.dataSize);
      return {
        ebmlHeaderBytes: bytes.subarray(0, ebmlEnd),
        segmentDataStart,
        segmentDataEnd,
      };
    }
    if (header.id === ID_VOID && !header.isUnknown) {
      const next = header.dataStart + header.dataSize;
      if (next <= pos) return null;
      pos = next;
      continue;
    }
    return null;
  }
  return null;
}

function parseInfo(
  bytes: ByteArray,
  dataStart: number,
  dataEnd: number,
): ParsedInfo {
  let timecodeScale = DEFAULT_TIMECODE_SCALE_NS;
  let existingDuration: number | null = null;
  const preservedChildren: ByteArray[] = [];

  let pos = dataStart;
  while (pos < dataEnd) {
    const child = readElementHeader(bytes, pos, dataEnd);
    if (!child || child.isUnknown) break;
    const childEnd = Math.min(dataEnd, child.dataStart + child.dataSize);
    if (childEnd <= pos) break;

    if (child.id === ID_TIMECODE_SCALE) {
      const scale = readUint(bytes, child.dataStart, childEnd - child.dataStart);
      if (scale > 0) {
        timecodeScale = scale;
      }
      preservedChildren.push(bytes.subarray(child.start, childEnd));
    } else if (child.id === ID_DURATION) {
      existingDuration = readFloat(
        bytes,
        child.dataStart,
        childEnd - child.dataStart,
      );
    } else if (child.id !== ID_VOID) {
      preservedChildren.push(bytes.subarray(child.start, childEnd));
    }

    pos = childEnd;
  }

  return { timecodeScale, existingDuration, preservedChildren };
}

function parseTrackInfo(
  bytes: Uint8Array,
  dataStart: number,
  dataEnd: number,
): ParsedTrackInfo {
  let firstTrackNumber = 0;
  let pos = dataStart;

  while (pos < dataEnd) {
    const child = readElementHeader(bytes, pos, dataEnd);
    if (!child || child.isUnknown) break;
    const childEnd = Math.min(dataEnd, child.dataStart + child.dataSize);
    if (childEnd <= pos) break;

    if (child.id === ID_TRACK_ENTRY) {
      let trackNumber = 0;
      let trackType = 0;
      let entryPos = child.dataStart;
      while (entryPos < childEnd) {
        const prop = readElementHeader(bytes, entryPos, childEnd);
        if (!prop || prop.isUnknown) break;
        const propEnd = Math.min(childEnd, prop.dataStart + prop.dataSize);
        if (propEnd <= entryPos) break;

        if (prop.id === ID_TRACK_NUMBER) {
          trackNumber = readUint(bytes, prop.dataStart, propEnd - prop.dataStart);
        } else if (prop.id === ID_TRACK_TYPE) {
          trackType = readUint(bytes, prop.dataStart, propEnd - prop.dataStart);
        }
        entryPos = propEnd;
      }

      if (trackNumber > 0) {
        if (firstTrackNumber === 0) {
          firstTrackNumber = trackNumber;
        }
        if (trackType === TRACK_TYPE_VIDEO) {
          return { trackNumber, hasVideoTrack: true };
        }
      }
    }

    pos = childEnd;
  }

  return {
    trackNumber: firstTrackNumber > 0 ? firstTrackNumber : 1,
    hasVideoTrack: false,
  };
}

function readBlockHeader(
  bytes: Uint8Array,
  dataStart: number,
  dataEnd: number,
): ParsedBlockHeader | null {
  const trackVint = readVintSize(bytes, dataStart, dataEnd);
  if (!trackVint || trackVint.isUnknown || trackVint.value <= 0) return null;
  const tsOffset = dataStart + trackVint.length;
  if (tsOffset + 3 > dataEnd) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset + tsOffset, 2);
  return {
    trackNumber: trackVint.value,
    relativeTimecode: view.getInt16(0, false),
    flags: bytes[tsOffset + 2],
  };
}

function parseCluster(
  bytes: Uint8Array,
  header: ElementHeader,
  segmentDataEnd: number,
): ParsedCluster {
  const limit = header.isUnknown
    ? segmentDataEnd
    : Math.min(segmentDataEnd, header.dataStart + header.dataSize);
  const wasTruncated =
    !header.isUnknown && header.dataStart + header.dataSize > segmentDataEnd;

  let timecode = 0;
  let hasBlock = false;
  let maxRelativeTs = -Infinity;
  let hasBlockDuration = false;
  let maxRelativeBlockEnd = -Infinity;
  let end = limit;
  const firstKeyframeRelTsByTrack = new Map<number, number>();

  const recordKeyframe = (trackNumber: number, relTs: number) => {
    const existing = firstKeyframeRelTsByTrack.get(trackNumber);
    if (existing === undefined || relTs < existing) {
      firstKeyframeRelTsByTrack.set(trackNumber, relTs);
    }
  };

  let pos = header.dataStart;
  while (pos < limit) {
    const child = readElementHeader(bytes, pos, limit);
    if (!child) {
      if (header.isUnknown) {
        end = pos;
      }
      break;
    }

    if (header.isUnknown && SEGMENT_BOUNDARY_IDS.has(child.id)) {
      end = pos;
      break;
    }

    if (child.isUnknown) {
      break;
    }

    const childEnd = Math.min(limit, child.dataStart + child.dataSize);
    if (childEnd <= pos) break;

    if (child.id === ID_TIMECODE) {
      timecode = readUint(bytes, child.dataStart, childEnd - child.dataStart);
    } else if (child.id === ID_SIMPLE_BLOCK) {
      const block = readBlockHeader(bytes, child.dataStart, childEnd);
      if (block !== null) {
        hasBlock = true;
        if (block.relativeTimecode > maxRelativeTs) {
          maxRelativeTs = block.relativeTimecode;
        }
        if ((block.flags & 0x80) !== 0) {
          recordKeyframe(block.trackNumber, block.relativeTimecode);
        }
      }
    } else if (child.id === ID_BLOCK_GROUP) {
      let blockHeader: ParsedBlockHeader | null = null;
      let blockDuration: number | null = null;
      let hasReferenceBlock = false;
      let groupPos = child.dataStart;
      while (groupPos < childEnd) {
        const sub = readElementHeader(bytes, groupPos, childEnd);
        if (!sub || sub.isUnknown) break;
        const subEnd = Math.min(childEnd, sub.dataStart + sub.dataSize);
        if (subEnd <= groupPos) break;

        if (sub.id === ID_BLOCK) {
          blockHeader = readBlockHeader(bytes, sub.dataStart, subEnd);
        } else if (sub.id === ID_BLOCK_DURATION) {
          blockDuration = readUint(bytes, sub.dataStart, subEnd - sub.dataStart);
        } else if (sub.id === ID_REFERENCE_BLOCK) {
          hasReferenceBlock = true;
        }
        groupPos = subEnd;
      }

      if (blockHeader !== null) {
        hasBlock = true;
        if (blockHeader.relativeTimecode > maxRelativeTs) {
          maxRelativeTs = blockHeader.relativeTimecode;
        }
        if (!hasReferenceBlock) {
          recordKeyframe(blockHeader.trackNumber, blockHeader.relativeTimecode);
        }
        if (blockDuration !== null && blockDuration > 0) {
          hasBlockDuration = true;
          const relEnd = blockHeader.relativeTimecode + blockDuration;
          if (relEnd > maxRelativeBlockEnd) {
            maxRelativeBlockEnd = relEnd;
          }
        }
      }
    }

    pos = childEnd;
  }

  const maxTimestampTicks = hasBlock
    ? Math.max(timecode, timecode + maxRelativeTs)
    : timecode;
  const maxBlockEndTicks = hasBlockDuration
    ? Math.max(timecode, timecode + maxRelativeBlockEnd)
    : 0;

  return {
    start: header.start,
    dataStart: header.dataStart,
    end,
    isUnknownSize: header.isUnknown,
    wasTruncated,
    timecode,
    maxTimestampTicks,
    maxBlockEndTicks,
    firstKeyframeRelTsByTrack,
  };
}

function parseCuesEntries(
  bytes: Uint8Array,
  dataStart: number,
  dataEnd: number,
): ParsedCueEntry[] {
  const entries: ParsedCueEntry[] = [];
  let pos = dataStart;

  while (pos < dataEnd) {
    const cuePoint = readElementHeader(bytes, pos, dataEnd);
    if (!cuePoint || cuePoint.isUnknown) break;
    const cuePointEnd = Math.min(dataEnd, cuePoint.dataStart + cuePoint.dataSize);
    if (cuePointEnd <= pos) break;

    if (cuePoint.id === ID_CUE_POINT) {
      let cueTime: number | null = null;
      const trackPositions: { trackNumber: number; clusterPosition: number }[] = [];
      let ptPos = cuePoint.dataStart;

      while (ptPos < cuePointEnd) {
        const sub = readElementHeader(bytes, ptPos, cuePointEnd);
        if (!sub || sub.isUnknown) break;
        const subEnd = Math.min(cuePointEnd, sub.dataStart + sub.dataSize);
        if (subEnd <= ptPos) break;

        if (sub.id === ID_CUE_TIME) {
          cueTime = readUint(bytes, sub.dataStart, subEnd - sub.dataStart);
        } else if (sub.id === ID_CUE_TRACK_POSITIONS) {
          let trackNumber: number | null = null;
          let clusterPosition: number | null = null;
          let tpPos = sub.dataStart;
          while (tpPos < subEnd) {
            const prop = readElementHeader(bytes, tpPos, subEnd);
            if (!prop || prop.isUnknown) break;
            const propEnd = Math.min(subEnd, prop.dataStart + prop.dataSize);
            if (propEnd <= tpPos) break;

            if (prop.id === ID_CUE_TRACK) {
              trackNumber = readUint(bytes, prop.dataStart, propEnd - prop.dataStart);
            } else if (prop.id === ID_CUE_CLUSTER_POSITION) {
              clusterPosition = readUint(
                bytes,
                prop.dataStart,
                propEnd - prop.dataStart,
              );
            }
            tpPos = propEnd;
          }
          if (trackNumber !== null && clusterPosition !== null) {
            trackPositions.push({ trackNumber, clusterPosition });
          }
        }
        ptPos = subEnd;
      }

      if (cueTime !== null) {
        for (const tp of trackPositions) {
          entries.push({
            timecode: cueTime,
            trackNumber: tp.trackNumber,
            clusterPosition: tp.clusterPosition,
          });
        }
      }
    }

    pos = cuePointEnd;
  }

  return entries;
}

function clusterContainsKeyframeForTrack(
  bytes: Uint8Array,
  clusterOffset: number,
  segmentDataEnd: number,
  targetTrackNumber: number,
): boolean {
  const header = readElementHeader(bytes, clusterOffset, segmentDataEnd);
  if (!header || header.id !== ID_CLUSTER) return false;

  const limit = header.isUnknown
    ? segmentDataEnd
    : Math.min(segmentDataEnd, header.dataStart + header.dataSize);

  let pos = header.dataStart;
  while (pos < limit) {
    const child = readElementHeader(bytes, pos, limit);
    if (!child) break;
    if (header.isUnknown && SEGMENT_BOUNDARY_IDS.has(child.id)) break;
    if (child.isUnknown) break;

    const childEnd = Math.min(limit, child.dataStart + child.dataSize);
    if (childEnd <= pos) break;

    if (child.id === ID_SIMPLE_BLOCK) {
      const block = readBlockHeader(bytes, child.dataStart, childEnd);
      if (
        block !== null &&
        block.trackNumber === targetTrackNumber &&
        (block.flags & 0x80) !== 0
      ) {
        return true;
      }
    } else if (child.id === ID_BLOCK_GROUP) {
      let blockTrack: number | null = null;
      let hasReferenceBlock = false;
      let groupPos = child.dataStart;
      while (groupPos < childEnd) {
        const sub = readElementHeader(bytes, groupPos, childEnd);
        if (!sub || sub.isUnknown) break;
        const subEnd = Math.min(childEnd, sub.dataStart + sub.dataSize);
        if (subEnd <= groupPos) break;

        if (sub.id === ID_BLOCK) {
          const block = readBlockHeader(bytes, sub.dataStart, subEnd);
          if (block !== null) {
            blockTrack = block.trackNumber;
          }
        } else if (sub.id === ID_REFERENCE_BLOCK) {
          hasReferenceBlock = true;
        }
        groupPos = subEnd;
      }
      if (blockTrack === targetTrackNumber && !hasReferenceBlock) {
        return true;
      }
    }

    pos = childEnd;
  }

  return false;
}

function areCuesKeyframeValid(
  bytes: Uint8Array,
  segmentDataStart: number,
  segmentDataEnd: number,
  cuesHeader: ElementHeader,
  trackInfo: ParsedTrackInfo,
): boolean {
  if (cuesHeader.isUnknown || cuesHeader.dataSize <= 0) {
    return false;
  }

  const cuesEnd = Math.min(
    segmentDataEnd,
    cuesHeader.dataStart + cuesHeader.dataSize,
  );
  const allEntries = parseCuesEntries(bytes, cuesHeader.dataStart, cuesEnd);
  if (allEntries.length === 0) {
    return false;
  }

  const targetEntries = allEntries.filter(
    (entry) => entry.trackNumber === trackInfo.trackNumber,
  );
  if (targetEntries.length === 0) {
    return false;
  }

  // Every CuePoint for the primary track must point to a real Cluster containing
  // a keyframe for that track. Delta-only CuePoints stall Chromium's demuxer.
  for (const entry of targetEntries) {
    const absOffset = segmentDataStart + entry.clusterPosition;
    if (absOffset < segmentDataStart || absOffset >= segmentDataEnd) {
      return false;
    }
    if (
      !clusterContainsKeyframeForTrack(
        bytes,
        absOffset,
        segmentDataEnd,
        trackInfo.trackNumber,
      )
    ) {
      return false;
    }
  }

  return true;
}

function parseSeekHeadEntries(
  bytes: Uint8Array,
  dataStart: number,
  dataEnd: number,
): SeekEntry[] {
  const entries: SeekEntry[] = [];
  let pos = dataStart;

  while (pos < dataEnd) {
    const child = readElementHeader(bytes, pos, dataEnd);
    if (!child || child.isUnknown) break;
    const childEnd = Math.min(dataEnd, child.dataStart + child.dataSize);
    if (childEnd <= pos) break;

    if (child.id === ID_SEEK) {
      let seekId: number | null = null;
      let seekPos: number | null = null;
      let subPos = child.dataStart;
      while (subPos < childEnd) {
        const sub = readElementHeader(bytes, subPos, childEnd);
        if (!sub || sub.isUnknown) break;
        const subEnd = Math.min(childEnd, sub.dataStart + sub.dataSize);
        if (subEnd <= subPos) break;

        if (sub.id === ID_SEEK_ID) {
          const idLen = subEnd - sub.dataStart;
          if (idLen >= 1 && idLen <= 4) {
            seekId = readUint(bytes, sub.dataStart, idLen);
          }
        } else if (sub.id === ID_SEEK_POSITION) {
          seekPos = readUint(bytes, sub.dataStart, subEnd - sub.dataStart);
        }
        subPos = subEnd;
      }

      if (seekId !== null && seekPos !== null) {
        entries.push({ id: seekId, position: seekPos });
      }
    }

    pos = childEnd;
  }

  return entries;
}

function buildSeekHead(entries: readonly SeekEntry[]): ByteArray {
  const seekElements = entries.map((entry) => {
    const seekIdEl = buildElement(ID_SEEK_ID, encodeElementId(entry.id));
    const seekPosEl = buildElement(ID_SEEK_POSITION, encodeUint(entry.position));
    return buildElement(ID_SEEK, concatBytes([seekIdEl, seekPosEl]));
  });
  return buildElement(ID_SEEK_HEAD, concatBytes(seekElements));
}

function buildCues(
  clusters: readonly { timecode: number; offset: number }[],
  trackNumber: number,
): ByteArray {
  const cueTrackEl = buildElement(ID_CUE_TRACK, encodeUint(trackNumber));
  const cuePoints = clusters.map((cluster) => {
    const cueTimeEl = buildElement(ID_CUE_TIME, encodeUint(cluster.timecode));
    const cueClusterPosEl = buildElement(
      ID_CUE_CLUSTER_POSITION,
      encodeUint(cluster.offset),
    );
    const cueTrackPosEl = buildElement(
      ID_CUE_TRACK_POSITIONS,
      concatBytes([cueTrackEl, cueClusterPosEl]),
    );
    return buildElement(ID_CUE_POINT, concatBytes([cueTimeEl, cueTrackPosEl]));
  });
  return buildElement(ID_CUES, concatBytes(cuePoints));
}

function makeSliceGroup(
  bytes: ByteArray,
  header: ElementHeader,
  end: number,
): EmittedSliceGroup {
  const wasTruncated =
    !header.isUnknown && header.dataStart + header.dataSize > end;
  if (!header.isUnknown && !wasTruncated) {
    const slice = bytes.subarray(header.start, end);
    return { parts: [slice], byteLength: slice.byteLength };
  }
  const payload = bytes.subarray(header.dataStart, end);
  const patchedHeader = concatBytes([
    encodeElementId(header.id),
    encodeVintSize(payload.byteLength),
  ]);
  return {
    parts: [patchedHeader, payload],
    byteLength: patchedHeader.byteLength + payload.byteLength,
  };
}

export async function hasWebmSeekMetadata(blob: Blob): Promise<boolean> {
  if (!isLikelyWebmType(blob.type) || blob.size < MIN_WEBM_BYTES) {
    return true;
  }

  try {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const segment = locateSegment(bytes);
    if (!segment) {
      return true;
    }

    const { segmentDataStart, segmentDataEnd } = segment;
    let hasDuration = false;
    let hasTracks = false;
    let trackInfo: ParsedTrackInfo = { trackNumber: 1, hasVideoTrack: false };
    let cuesHeader: ElementHeader | null = null;

    const inspectInfoAt = (offset: number) => {
      const hdr = readElementHeader(bytes, offset, segmentDataEnd);
      if (!hdr || hdr.id !== ID_INFO || hdr.isUnknown) return;
      const end = Math.min(segmentDataEnd, hdr.dataStart + hdr.dataSize);
      const info = parseInfo(bytes, hdr.dataStart, end);
      if (isValidDuration(info.existingDuration)) {
        hasDuration = true;
      }
    };

    const inspectTracksAt = (offset: number) => {
      const hdr = readElementHeader(bytes, offset, segmentDataEnd);
      if (!hdr || hdr.id !== ID_TRACKS || hdr.isUnknown) return;
      const end = Math.min(segmentDataEnd, hdr.dataStart + hdr.dataSize);
      trackInfo = parseTrackInfo(bytes, hdr.dataStart, end);
      hasTracks = true;
    };

    const inspectCuesAt = (offset: number) => {
      const hdr = readElementHeader(bytes, offset, segmentDataEnd);
      if (!hdr || hdr.id !== ID_CUES) return;
      cuesHeader = hdr;
    };

    let pos = segmentDataStart;
    while (pos < segmentDataEnd && !(hasDuration && hasTracks && cuesHeader !== null)) {
      const header = readElementHeader(bytes, pos, segmentDataEnd);
      if (!header) break;

      if (header.id === ID_SEEK_HEAD && !header.isUnknown) {
        const end = Math.min(segmentDataEnd, header.dataStart + header.dataSize);
        const entries = parseSeekHeadEntries(bytes, header.dataStart, end);
        for (const entry of entries) {
          const targetOffset = segmentDataStart + entry.position;
          if (targetOffset < segmentDataStart || targetOffset >= segmentDataEnd) {
            continue;
          }
          if (entry.id === ID_INFO && !hasDuration) {
            inspectInfoAt(targetOffset);
          } else if (entry.id === ID_TRACKS && !hasTracks) {
            inspectTracksAt(targetOffset);
          } else if (entry.id === ID_CUES && cuesHeader === null) {
            inspectCuesAt(targetOffset);
          }
        }
        if (hasDuration && hasTracks && cuesHeader !== null) {
          break;
        }
        if (end <= pos) break;
        pos = end;
        continue;
      }

      if (header.id === ID_INFO && !header.isUnknown) {
        const end = Math.min(segmentDataEnd, header.dataStart + header.dataSize);
        const info = parseInfo(bytes, header.dataStart, end);
        if (isValidDuration(info.existingDuration)) {
          hasDuration = true;
        }
        if (end <= pos) break;
        pos = end;
        continue;
      }

      if (header.id === ID_TRACKS && !header.isUnknown) {
        const end = Math.min(segmentDataEnd, header.dataStart + header.dataSize);
        trackInfo = parseTrackInfo(bytes, header.dataStart, end);
        hasTracks = true;
        if (end <= pos) break;
        pos = end;
        continue;
      }

      if (header.id === ID_CUES) {
        cuesHeader = header;
        if (header.isUnknown) break;
        const end = Math.min(segmentDataEnd, header.dataStart + header.dataSize);
        if (end <= pos) break;
        pos = end;
        continue;
      }

      if (header.isUnknown) {
        if (header.id === ID_CLUSTER) {
          const cluster = parseCluster(bytes, header, segmentDataEnd);
          if (cluster.end <= pos) break;
          pos = cluster.end;
          continue;
        }
        break;
      }

      const next = Math.min(segmentDataEnd, header.dataStart + header.dataSize);
      if (next <= pos) break;
      pos = next;
    }

    if (!hasDuration || cuesHeader === null) {
      return false;
    }

    return areCuesKeyframeValid(
      bytes,
      segmentDataStart,
      segmentDataEnd,
      cuesHeader,
      trackInfo,
    );
  } catch {
    return true;
  }
}

export async function fixWebmSeekable(
  blob: Blob,
  fallbackDurationMs: number,
  options?: FixWebmSeekableOptions,
): Promise<Blob> {
  if (!blob.type.toLowerCase().includes("webm") || blob.size < MIN_WEBM_BYTES) {
    return blob;
  }

  try {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const segment = locateSegment(bytes);
    if (!segment) {
      return blob;
    }

    const { ebmlHeaderBytes, segmentDataStart, segmentDataEnd } = segment;

    let parsedInfo: ParsedInfo | null = null;
    let tracksGroup: EmittedSliceGroup | null = null;
    let trackInfo: ParsedTrackInfo = { trackNumber: 1, hasVideoTrack: false };
    let existingCuesHeader: ElementHeader | null = null;
    const extraGroups: EmittedSliceGroup[] = [];
    const clusters: ParsedCluster[] = [];

    let pos = segmentDataStart;
    while (pos < segmentDataEnd) {
      const header = readElementHeader(bytes, pos, segmentDataEnd);
      if (!header) break;

      if (header.id === ID_CLUSTER) {
        const cluster = parseCluster(bytes, header, segmentDataEnd);
        clusters.push(cluster);
        if (cluster.end <= pos) break;
        pos = cluster.end;
        continue;
      }

      if (header.id === ID_CUES) {
        existingCuesHeader = header;
        if (header.isUnknown) break;
        const next = Math.min(segmentDataEnd, header.dataStart + header.dataSize);
        if (next <= pos) break;
        pos = next;
        continue;
      }

      if (header.isUnknown) {
        break;
      }

      const end = Math.min(segmentDataEnd, header.dataStart + header.dataSize);
      if (end <= pos) break;

      if (header.id === ID_INFO) {
        parsedInfo = parseInfo(bytes, header.dataStart, end);
      } else if (header.id === ID_TRACKS) {
        trackInfo = parseTrackInfo(bytes, header.dataStart, end);
        tracksGroup = makeSliceGroup(bytes, header, end);
      } else if (header.id !== ID_SEEK_HEAD && header.id !== ID_VOID) {
        extraGroups.push(makeSliceGroup(bytes, header, end));
      }

      pos = end;
    }

    if (clusters.length === 0) {
      return blob;
    }

    // Already seekable (positive Duration + keyframe-only Cues) -> idempotent no-op
    if (
      !options?.forceRebuild &&
      parsedInfo &&
      isValidDuration(parsedInfo.existingDuration) &&
      existingCuesHeader !== null &&
      areCuesKeyframeValid(
        bytes,
        segmentDataStart,
        segmentDataEnd,
        existingCuesHeader,
        trackInfo,
      )
    ) {
      return blob;
    }

    const scaleNs = parsedInfo?.timecodeScale || DEFAULT_TIMECODE_SCALE_NS;
    const safeFallbackMs =
      Number.isFinite(fallbackDurationMs) && fallbackDurationMs > 0
        ? fallbackDurationMs
        : 1000;
    const fallbackTicks = Math.max(1, (safeFallbackMs * 1_000_000) / scaleNs);
    const oneFrameTicks = (DEFAULT_FRAME_DURATION_MS * 1_000_000) / scaleNs;

    let maxTimestampTicks = 0;
    let maxBlockEndTicks = 0;
    for (const cluster of clusters) {
      if (cluster.maxTimestampTicks > maxTimestampTicks) {
        maxTimestampTicks = cluster.maxTimestampTicks;
      }
      if (cluster.maxBlockEndTicks > maxBlockEndTicks) {
        maxBlockEndTicks = cluster.maxBlockEndTicks;
      }
    }

    const durationTicks =
      maxTimestampTicks > 0 || maxBlockEndTicks > 0
        ? Math.max(
            maxTimestampTicks > 0 ? maxTimestampTicks + oneFrameTicks : 0,
            maxBlockEndTicks,
          )
        : fallbackTicks;

    const infoChildren: ByteArray[] = parsedInfo
      ? [...parsedInfo.preservedChildren]
      : [buildElement(ID_TIMECODE_SCALE, encodeUint(scaleNs))];
    infoChildren.push(buildElement(ID_DURATION, encodeFloat64(durationTicks)));
    const infoBytes = buildElement(ID_INFO, concatBytes(infoChildren));

    const tracksByteLength = tracksGroup ? tracksGroup.byteLength : 0;
    let extrasByteLength = 0;
    for (const group of extraGroups) {
      extrasByteLength += group.byteLength;
    }

    const clusterOutputs: {
      timecode: number;
      firstKeyframeRelTsByTrack: Map<number, number>;
      group: EmittedSliceGroup;
    }[] = [];
    let totalClustersByteLength = 0;
    for (const cluster of clusters) {
      let group: EmittedSliceGroup;
      if (!cluster.isUnknownSize && !cluster.wasTruncated) {
        const slice = bytes.subarray(cluster.start, cluster.end);
        group = { parts: [slice], byteLength: slice.byteLength };
      } else {
        const payload = bytes.subarray(cluster.dataStart, cluster.end);
        const patchedHeader = concatBytes([
          encodeElementId(ID_CLUSTER),
          encodeVintSize(payload.byteLength),
        ]);
        group = {
          parts: [patchedHeader, payload],
          byteLength: patchedHeader.byteLength + payload.byteLength,
        };
      }
      clusterOutputs.push({
        timecode: cluster.timecode,
        firstKeyframeRelTsByTrack: cluster.firstKeyframeRelTsByTrack,
        group,
      });
      totalClustersByteLength += group.byteLength;
    }

    // Converge SeekHead byte length (monotonically non-decreasing -> converges in 2-3 passes)
    let seekHeadLen = 0;
    let seekHeadBytes: ByteArray = new Uint8Array(0);
    let clustersStartOffset = 0;
    let cuesOffset = 0;

    for (let pass = 0; pass < 8; pass++) {
      const infoOffset = seekHeadLen;
      const tracksOffset = infoOffset + infoBytes.byteLength;
      clustersStartOffset = tracksOffset + tracksByteLength + extrasByteLength;
      cuesOffset = clustersStartOffset + totalClustersByteLength;

      const seekEntries: SeekEntry[] = [{ id: ID_INFO, position: infoOffset }];
      if (tracksGroup) {
        seekEntries.push({ id: ID_TRACKS, position: tracksOffset });
      }
      seekEntries.push({ id: ID_CUES, position: cuesOffset });

      seekHeadBytes = buildSeekHead(seekEntries);
      if (seekHeadBytes.byteLength === seekHeadLen) {
        break;
      }
      seekHeadLen = seekHeadBytes.byteLength;
    }

    if (seekHeadBytes.byteLength !== seekHeadLen) {
      return blob;
    }

    // Emit CuePoint entries ONLY for Clusters containing a keyframe on the target track.
    // Delta-only Clusters must never appear in Cues or Chromium's demuxer fails seeking.
    const cueTargets: { timecode: number; offset: number }[] = [];
    let clusterCursor = clustersStartOffset;
    let lastCueTime = -1;
    for (let i = 0; i < clusterOutputs.length; i++) {
      const item = clusterOutputs[i];
      const keyframeRelTs = item.firstKeyframeRelTsByTrack.get(
        trackInfo.trackNumber,
      );
      if (keyframeRelTs !== undefined) {
        const rawCueTime = Math.max(0, item.timecode + keyframeRelTs);
        const cueTime = i === 0 && item.timecode === 0 ? 0 : rawCueTime;
        if (cueTargets.length === 0 || cueTime > lastCueTime) {
          cueTargets.push({ timecode: cueTime, offset: clusterCursor });
          lastCueTime = cueTime;
        }
      }
      clusterCursor += item.group.byteLength;
    }

    if (cueTargets.length === 0 && clusterOutputs.length > 0) {
      cueTargets.push({
        timecode: Math.max(0, clusterOutputs[0].timecode),
        offset: clustersStartOffset,
      });
    }

    const cuesBytes = buildCues(cueTargets, trackInfo.trackNumber);
    const segmentPayloadSize = cuesOffset + cuesBytes.byteLength;
    const segmentHeaderBytes = concatBytes([
      encodeElementId(ID_SEGMENT),
      encodeFixed8ByteVint(segmentPayloadSize),
    ]);

    const blobParts: BlobPart[] = [
      ebmlHeaderBytes,
      segmentHeaderBytes,
      seekHeadBytes,
      infoBytes,
    ];
    if (tracksGroup) {
      for (const part of tracksGroup.parts) {
        blobParts.push(part);
      }
    }
    for (const group of extraGroups) {
      for (const part of group.parts) {
        blobParts.push(part);
      }
    }
    for (const item of clusterOutputs) {
      for (const part of item.group.parts) {
        blobParts.push(part);
      }
    }
    blobParts.push(cuesBytes);

    return new Blob(blobParts, { type: blob.type || "video/webm" });
  } catch (err) {
    console.warn("fixWebmSeekable fallback:", err);
    return blob;
  }
}
