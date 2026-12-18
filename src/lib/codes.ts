import { randomInt } from 'crypto';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
/** FBN-XXXX-XXXX — about 850 billion combinations, so codes can't be guessed. */
export function newInviteCode() {
  const pick = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `FBN-${pick()}-${pick()}`;
}
