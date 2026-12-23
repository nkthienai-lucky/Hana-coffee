// SPEC-API-01 §4
const tlv = (id: string, value: string): string =>
  id + String(value.length).padStart(2, '0') + value;

export function crc16(text: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i += 1) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildVietQr(input: {
  bin: string;
  account: string;
  amount: number;
  content: string;
}): string {
  const receiver = tlv('00', input.bin) + tlv('01', input.account);
  const body =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', tlv('00', 'A000000727') + tlv('01', receiver) + tlv('02', 'QRIBFTTA')) +
    tlv('53', '704') +
    tlv('54', String(input.amount)) +
    tlv('58', 'VN') +
    tlv('62', tlv('08', input.content)) +
    '6304';
  return body + crc16(body);
}
