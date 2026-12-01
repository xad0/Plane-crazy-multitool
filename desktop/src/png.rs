//! A small PNG writer for the dyno picture. Rows are stored as differences from
//! the pixel to the left and runs are packed, which suits flat graph images.

/// Bits are written lowest first, as deflate wants them.
struct Bits {
    out: Vec<u8>,
    pending: u32,
    used: u32,
}

impl Bits {
    fn put(&mut self, value: u32, count: u32) {
        self.pending |= value << self.used;
        self.used += count;
        while self.used >= 8 {
            self.out.push(self.pending as u8);
            self.pending >>= 8;
            self.used -= 8;
        }
    }

    /// Huffman codes go in highest bit first.
    fn code(&mut self, code: u32, count: u32) {
        self.put(code.reverse_bits() >> (32 - count), count);
    }

    /// One literal or length symbol of the fixed Huffman table.
    fn symbol(&mut self, symbol: u32) {
        match symbol {
            0..=143 => self.code(0x30 + symbol, 8),
            144..=255 => self.code(0x190 + symbol - 144, 9),
            256..=279 => self.code(symbol - 256, 7),
            _ => self.code(0xc0 + symbol - 280, 8),
        }
    }

    /// Repeats the previous byte `length` times (3 to 258).
    fn run(&mut self, length: u32) {
        const BASE: [u32; 29] = [
            3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99,
            115, 131, 163, 195, 227, 258,
        ];
        const EXTRA: [u32; 29] = [
            0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
        ];
        let index = BASE.iter().rposition(|&base| base <= length).unwrap_or(0);
        self.symbol(257 + index as u32);
        self.put(length - BASE[index], EXTRA[index]);
        // Distance code 0: one byte back.
        self.code(0, 5);
    }
}

fn zlib(data: &[u8]) -> Vec<u8> {
    let mut bits = Bits {
        out: vec![0x78, 0x01],
        pending: 0,
        used: 0,
    };
    // A single, last block using the fixed table.
    bits.put(1, 1);
    bits.put(1, 2);
    let mut at = 0;
    while at < data.len() {
        let byte = data[at];
        bits.symbol(byte.into());
        at += 1;
        let mut left = data[at..].iter().take_while(|&&next| next == byte).count();
        at += left;
        while left >= 3 {
            let length = left.min(258);
            bits.run(length as u32);
            left -= length;
        }
        for _ in 0..left {
            bits.symbol(byte.into());
        }
    }
    bits.symbol(256);
    bits.put(0, 7);
    let (mut a, mut b) = (1u32, 0u32);
    for &byte in data {
        a = (a + u32::from(byte)) % 65521;
        b = (b + a) % 65521;
    }
    bits.out.extend((b << 16 | a).to_be_bytes());
    bits.out
}

fn crc(data: &[u8]) -> u32 {
    !data.iter().fold(!0u32, |mut crc, &byte| {
        crc ^= u32::from(byte);
        for _ in 0..8 {
            crc = (crc >> 1) ^ (0xedb8_8320 & (crc & 1).wrapping_neg());
        }
        crc
    })
}

fn chunk(out: &mut Vec<u8>, name: &[u8; 4], body: &[u8]) {
    out.extend((body.len() as u32).to_be_bytes());
    let start = out.len();
    out.extend(name);
    out.extend(body);
    let sum = crc(&out[start..]);
    out.extend(sum.to_be_bytes());
}

/// An opaque picture from RGBA pixels, row by row. `None` if the size is wrong.
pub fn encode(width: usize, height: usize, rgba: &[u8]) -> Option<Vec<u8>> {
    if width == 0 || height == 0 || rgba.len() != width.checked_mul(height)?.checked_mul(4)? {
        return None;
    }
    let mut rows = Vec::with_capacity(height * (width * 3 + 1));
    for row in rgba.chunks_exact(width * 4) {
        // Filter 1: each byte minus the one a pixel to the left.
        rows.push(1);
        let mut left = [0u8; 3];
        for pixel in row.as_chunks::<4>().0 {
            for channel in 0..3 {
                rows.push(pixel[channel].wrapping_sub(left[channel]));
                left[channel] = pixel[channel];
            }
        }
    }
    let mut header = Vec::new();
    header.extend((width as u32).to_be_bytes());
    header.extend((height as u32).to_be_bytes());
    // 8 bits, RGB, default compression, filtering and no interlace.
    header.extend([8, 2, 0, 0, 0]);
    let mut out = b"\x89PNG\r\n\x1a\n".to_vec();
    chunk(&mut out, b"IHDR", &header);
    chunk(&mut out, b"IDAT", &zlib(&rows));
    chunk(&mut out, b"IEND", &[]);
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checksums_match_the_standard() {
        assert_eq!(crc(b"IEND"), 0xae42_6082);
        assert_eq!(&zlib(b"a")[zlib(b"a").len() - 4..], [0, 0x62, 0, 0x62]);
    }

    #[test]
    fn flat_pictures_pack_small_and_bad_sizes_are_refused() {
        let flat = vec![40u8; 200 * 100 * 4];
        let png = encode(200, 100, &flat).unwrap();
        assert!(png.starts_with(b"\x89PNG") && png.len() < 2_000);
        assert!(encode(3, 3, &flat).is_none());
        assert!(encode(0, 0, &[]).is_none());
    }
}
